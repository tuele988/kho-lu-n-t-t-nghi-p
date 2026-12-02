using System.Diagnostics;
using System.Text;
using System.Text.Json;
using Microsoft.ML;
using Microsoft.ML.Data;
using Microsoft.ML.Trainers;
using Microsoft.ML.Transforms.Text;

namespace EcommerceApi.Chatbot
{
    // Mô hình phân loại ý định (intent classification) bằng ML.NET.
    // Đăng ký Singleton: model chỉ nạp 1 lần, PredictionEngine không thread-safe nên dự đoán phải lock.
    public class IntentClassifier
    {
        private const string LabelKey = "LabelKey";
        private const int Seed = 42;
        private static readonly int[] BenchmarkSeeds = { 42, 7, 2024, 123, 999 };
        private static readonly JsonSerializerOptions JsonOptions = new() { WriteIndented = true };

        private readonly MLContext _ml = new(seed: Seed);
        private readonly string _dataPath;
        private readonly string _evalPath;
        private readonly string _modelPath;
        private readonly string _reportPath;
        private readonly string _benchmarkPath;
        private readonly ILogger _logger;
        private readonly object _predictLock = new();
        private readonly object _trainLock = new();
        private PredictionEngine<IntentData, IntentPrediction>? _engine;

        public TrainingReport? LastReport { get; private set; }

        public IntentClassifier(IWebHostEnvironment env, ILogger<IntentClassifier> logger)
            : this(Path.Combine(env.ContentRootPath, "Chatbot", "Data", "intents.tsv"),
                   Path.Combine(env.ContentRootPath, "Chatbot", "intent_model.zip"),
                   logger)
        {
        }

        public IntentClassifier(string dataPath, string modelPath, ILogger logger)
        {
            _dataPath = dataPath;
            _evalPath = Path.Combine(Path.GetDirectoryName(dataPath)!, "eval_thuc_te.tsv");
            _modelPath = modelPath;
            _reportPath = Path.ChangeExtension(modelPath, ".report.json");
            _benchmarkPath = Path.ChangeExtension(modelPath, ".benchmark.json");
            _logger = logger;
        }

        // Gọi lúc khởi động: đã có model mới hơn file dữ liệu thì nạp lại, ngược lại train mới
        // (kèm các câu admin đã gán nhãn từ chat thật, nếu có)
        public void EnsureModel(IReadOnlyCollection<(string Text, string Label)>? feedback = null)
        {
            var modelIsFresh = File.Exists(_modelPath)
                && File.GetLastWriteTimeUtc(_modelPath) >= File.GetLastWriteTimeUtc(_dataPath);
            if (!modelIsFresh)
            {
                Train(feedback: feedback);
                return;
            }

            SetModel(_ml.Model.Load(_modelPath, out _));
            try
            {
                if (File.Exists(_reportPath))
                    LastReport = JsonSerializer.Deserialize<TrainingReport>(File.ReadAllText(_reportPath));
            }
            catch (JsonException)
            {
                // báo cáo của phiên bản cũ -> bỏ qua, lần train sau sẽ ghi lại
            }
            _logger.LogInformation("Đã nạp mô hình phân loại ý định từ {Path}", _modelPath);
        }

        public IntentResult Predict(string text)
        {
            var input = new IntentData { Text = TextNormalizer.Normalize(text) };
            lock (_predictLock)
            {
                if (_engine == null) throw new InvalidOperationException("Mô hình phân loại ý định chưa được nạp");
                var prediction = _engine.Predict(input);
                var confidence = prediction.Score.Length == 0 ? 0f : prediction.Score.Max();
                return new IntentResult(prediction.Intent, confidence);
            }
        }

        // Các ý định mô hình biết (nhãn trong intents.tsv) – admin chỉ được gán nhãn trong danh sách này
        public IReadOnlyList<string> KnownIntents() =>
            LoadRows(_dataPath, normalize: false).Select(s => s.Label).Distinct().OrderBy(l => l).ToList();

        // Đánh giá (k-fold cross validation + tập kiểm tra độc lập), rồi train lại trên toàn bộ dữ liệu và lưu model.
        // Mỗi lần train dùng MLContext mới cùng seed -> luôn ra cùng một model, không phụ thuộc lần chạy trước.
        // feedback: câu khách hỏi thật do admin gán nhãn (trang "Huấn luyện chatbot"), được train cùng intents.tsv.
        public TrainingReport Train(int folds = 5, IReadOnlyCollection<(string Text, string Label)>? feedback = null)
        {
            lock (_trainLock)
            {
                var ml = new MLContext(seed: Seed);
                var samples = MergeFeedback(LoadRows(_dataPath, normalize: true), feedback);
                ApplyClassWeights(samples);
                var data = ml.Data.LoadFromEnumerable(samples);
                var pipeline = BuildPipeline(ml, Sdca(ml), FeatureSet.Full);

                var cv = ml.MulticlassClassification.CrossValidate(data, pipeline, folds, LabelKey, seed: Seed);
                var outOfFold = OutOfFold(ml, cv);

                var model = pipeline.Fit(data);
                Directory.CreateDirectory(Path.GetDirectoryName(_modelPath)!);
                ml.Model.Save(model, data.Schema, _modelPath);
                SetModel(model);

                var report = new TrainingReport(
                    Samples: samples.Count,
                    Intents: samples.Select(s => s.Label).Distinct().Count(),
                    Folds: folds,
                    MicroAccuracy: Math.Round(cv.Average(f => f.Metrics.MicroAccuracy), 4),
                    MacroAccuracy: Math.Round(cv.Average(f => f.Metrics.MacroAccuracy), 4),
                    LogLoss: Math.Round(cv.Average(f => f.Metrics.LogLoss), 4),
                    CrossValidation: IntentMetrics.Compute(outOfFold),
                    IndependentTest: EvaluateIndependent(ml, model, normalize: true),
                    ConfusionMatrix: IntentMetrics.FormatConfusionMatrix(outOfFold),
                    TrainedAt: DateTime.UtcNow,
                    FeedbackSamples: feedback?.Count ?? 0);
                File.WriteAllText(_reportPath, JsonSerializer.Serialize(report, JsonOptions));
                LastReport = report;

                _logger.LogInformation(
                    "Đã train mô hình ý định: {Samples} câu, {Intents} ý định, CV Accuracy={Acc:P1}, CV Macro-F1={F1:P1}, kiểm tra độc lập Accuracy={TestAcc:P1}",
                    report.Samples, report.Intents, report.CrossValidation.Accuracy, report.CrossValidation.MacroF1,
                    report.IndependentTest?.Accuracy);
                return report;
            }
        }

        // ---------- So sánh thuật toán và thử bỏ từng bước tiền xử lý (cho chương thực nghiệm) ----------

        // Các phần của vector đặc trưng: Full = n-gram từ 1–2 + n-gram ký tự 3 (đang dùng)
        private enum FeatureSet { Full, NoCharNgrams, WordUnigramsOnly }

        private record Variant(string Group, string Name, Func<MLContext, IEstimator<ITransformer>> Trainer, FeatureSet Features, bool Normalize);

        private static readonly Variant[] Variants =
        {
            new("Thuật toán", "SDCA Maximum Entropy (đang dùng)", Sdca, FeatureSet.Full, true),
            new("Thuật toán", "L-BFGS Maximum Entropy", Lbfgs, FeatureSet.Full, true),
            new("Thuật toán", "One-vs-All + Averaged Perceptron", OneVersusAllPerceptron, FeatureSet.Full, true),
            new("Thuật toán", "Naive Bayes", NaiveBayes, FeatureSet.Full, true),
            new("Tiền xử lý", "Bỏ chuẩn hoá tiếng Việt (chỉ chữ thường)", Sdca, FeatureSet.Full, false),
            new("Tiền xử lý", "Bỏ n-gram ký tự", Sdca, FeatureSet.NoCharNgrams, true),
            new("Tiền xử lý", "Chỉ từ đơn (unigram), không n-gram ký tự", Sdca, FeatureSet.WordUnigramsOnly, true),
        };

        // Chạy mọi cấu hình trên cùng dữ liệu với 5 seed khác nhau (chia fold + khởi tạo thuật toán khác nhau),
        // báo trung bình ± độ lệch chuẩn. Không thay đổi model bot đang dùng.
        public IReadOnlyList<BenchmarkRow> Benchmark(int folds = 5)
        {
            lock (_trainLock)
            {
                var rows = new List<BenchmarkRow>();
                foreach (var v in Variants)
                {
                    var samples = LoadSamples(_dataPath, v.Normalize);
                    var cvAcc = new List<double>();
                    var cvF1 = new List<double>();
                    var testAcc = new List<double>();
                    var testF1 = new List<double>();
                    var trainSeconds = new List<double>();

                    foreach (var seed in BenchmarkSeeds)
                    {
                        var ml = new MLContext(seed: seed);
                        var data = ml.Data.LoadFromEnumerable(samples);
                        var pipeline = BuildPipeline(ml, v.Trainer(ml), v.Features, lowercase: !v.Normalize);

                        var cv = IntentMetrics.Compute(OutOfFold(ml, ml.MulticlassClassification.CrossValidate(data, pipeline, folds, LabelKey, seed: seed)));
                        cvAcc.Add(cv.Accuracy);
                        cvF1.Add(cv.MacroF1);

                        var watch = Stopwatch.StartNew();
                        var model = pipeline.Fit(data);
                        trainSeconds.Add(watch.Elapsed.TotalSeconds);

                        var test = EvaluateIndependent(ml, model, v.Normalize);
                        if (test != null)
                        {
                            testAcc.Add(test.Accuracy);
                            testF1.Add(test.MacroF1);
                        }
                    }

                    rows.Add(new BenchmarkRow(v.Group, v.Name, BenchmarkSeeds.Length,
                        MeanStd.Of(cvAcc), MeanStd.Of(cvF1),
                        testAcc.Count > 0 ? MeanStd.Of(testAcc) : null,
                        testF1.Count > 0 ? MeanStd.Of(testF1) : null,
                        Math.Round(trainSeconds.Average(), 2)));
                    _logger.LogInformation("Benchmark {Name}: CV Accuracy={Acc:P1}, CV Macro-F1={F1:P1}", v.Name, cvAcc.Average(), cvF1.Average());
                }
                File.WriteAllText(_benchmarkPath, JsonSerializer.Serialize(rows, JsonOptions));
                return rows;
            }
        }

        private static IEstimator<ITransformer> Sdca(MLContext ml) =>
            ml.MulticlassClassification.Trainers.SdcaMaximumEntropy(new SdcaMaximumEntropyMulticlassTrainer.Options
            {
                LabelColumnName = LabelKey,
                FeatureColumnName = "Features",
                ExampleWeightColumnName = nameof(IntentData.Weight),
                NumberOfThreads = 1, // 1 luồng thì mỗi lần train ra cùng kết quả (tái lập được thí nghiệm)
            });

        private static IEstimator<ITransformer> Lbfgs(MLContext ml) =>
            ml.MulticlassClassification.Trainers.LbfgsMaximumEntropy(new LbfgsMaximumEntropyMulticlassTrainer.Options
            {
                LabelColumnName = LabelKey,
                FeatureColumnName = "Features",
                ExampleWeightColumnName = nameof(IntentData.Weight),
                NumberOfThreads = 1,
            });

        private static IEstimator<ITransformer> OneVersusAllPerceptron(MLContext ml) =>
            ml.MulticlassClassification.Trainers.OneVersusAll(
                // One-vs-All tự tạo nhãn đúng/sai cho từng ý định trong cột LabelKey, bộ phân loại nhị phân phải đọc cột đó
                ml.BinaryClassification.Trainers.AveragedPerceptron(labelColumnName: LabelKey, featureColumnName: "Features"),
                labelColumnName: LabelKey);

        private static IEstimator<ITransformer> NaiveBayes(MLContext ml) =>
            ml.MulticlassClassification.Trainers.NaiveBayes(LabelKey, "Features");

        // Pipeline: nhãn -> key, câu -> vector đặc trưng (n-gram), rồi bộ phân loại đa lớp
        private static IEstimator<ITransformer> BuildPipeline(MLContext ml, IEstimator<ITransformer> trainer, FeatureSet features, bool lowercase = false)
        {
            var featurizer = new TextFeaturizingEstimator.Options
            {
                // Mặc định câu đã được TextNormalizer chuẩn hoá; thí nghiệm "bỏ chuẩn hoá" thì chỉ đổi chữ thường
                CaseMode = lowercase ? TextNormalizingEstimator.CaseMode.Lower : TextNormalizingEstimator.CaseMode.None,
                KeepDiacritics = true,
                KeepPunctuations = false,
                KeepNumbers = true,
                WordFeatureExtractor = new WordBagEstimator.Options
                {
                    NgramLength = features == FeatureSet.WordUnigramsOnly ? 1 : 2,
                    UseAllLengths = true,
                },
                CharFeatureExtractor = features == FeatureSet.Full
                    ? new WordBagEstimator.Options { NgramLength = 3, UseAllLengths = false }
                    : null,
            };

            return ml.Transforms.Conversion.MapValueToKey(LabelKey, nameof(IntentData.Label))
                .Append(ml.Transforms.Text.FeaturizeText("Features", featurizer, nameof(IntentData.Text)))
                .Append(trainer)
                .Append(ml.Transforms.Conversion.MapKeyToValue("PredictedLabel"));
        }

        // Dự đoán của mọi câu khi chúng nằm trong fold kiểm tra
        private static List<(string Actual, string Predicted)> OutOfFold(
            MLContext ml, IReadOnlyList<TrainCatalogBase.CrossValidationResult<MulticlassClassificationMetrics>> cv) =>
            cv.SelectMany(f => ml.Data.CreateEnumerable<ScoredRow>(f.ScoredHoldOutSet, reuseRowObject: false))
              .Select(r => (r.Label, r.PredictedLabel))
              .ToList();

        // Đánh giá trên tập kiểm tra độc lập (nếu có file eval_thuc_te.tsv)
        private EvalMetrics? EvaluateIndependent(MLContext ml, ITransformer model, bool normalize)
        {
            if (!File.Exists(_evalPath)) return null;
            var evalData = ml.Data.LoadFromEnumerable(LoadSamples(_evalPath, normalize));
            var rows = ml.Data.CreateEnumerable<ScoredRow>(model.Transform(evalData), reuseRowObject: false)
                .Select(r => (r.Label, r.PredictedLabel))
                .ToList();
            return IntentMetrics.Compute(rows);
        }

        // File TSV + trọng số lớp (dùng cho benchmark / tập kiểm tra)
        private static List<IntentData> LoadSamples(string path, bool normalize)
        {
            var samples = LoadRows(path, normalize);
            ApplyClassWeights(samples);
            return samples;
        }

        // Gộp câu admin gán nhãn vào dữ liệu train. Câu trùng (sau chuẩn hoá) với một câu có sẵn thì
        // nhãn của admin thắng – đó chính là trường hợp bot đã hiểu sai cần sửa
        private static List<IntentData> MergeFeedback(List<IntentData> baseRows, IReadOnlyCollection<(string Text, string Label)>? feedback)
        {
            if (feedback == null || feedback.Count == 0) return baseRows;
            var extra = feedback
                .Select(f => new IntentData { Text = TextNormalizer.Normalize(f.Text), Label = f.Label.Trim() })
                .Where(f => f.Text.Length > 0 && f.Label.Length > 0)
                .GroupBy(f => f.Text).Select(g => g.Last()) // cùng một câu gán nhiều lần -> lấy lần gần nhất
                .ToList();
            var overridden = extra.Select(e => e.Text).ToHashSet();
            return baseRows.Where(r => !overridden.Contains(r.Text)).Concat(extra).ToList();
        }

        // Trọng số = số câu của ý định nhiều nhất / số câu của ý định này
        private static void ApplyClassWeights(List<IntentData> samples)
        {
            var counts = samples.GroupBy(s => s.Label).ToDictionary(g => g.Key, g => g.Count());
            var max = counts.Values.Max();
            foreach (var s in samples) s.Weight = (float)max / counts[s.Label];
        }

        // File TSV: cột 1 là câu hỏi, cột 2 là nhãn (các cột sau chỉ để ghi nguồn); dòng đầu là tiêu đề
        private static List<IntentData> LoadRows(string path, bool normalize)
        {
            return File.ReadLines(path, Encoding.UTF8)
                .Skip(1)
                .Select(line => line.Split('\t'))
                .Where(cols => cols.Length >= 2 && !string.IsNullOrWhiteSpace(cols[0]) && !string.IsNullOrWhiteSpace(cols[1]))
                .Select(cols => new IntentData
                {
                    Text = normalize ? TextNormalizer.Normalize(cols[0]) : cols[0].Trim(),
                    Label = cols[1].Trim(),
                })
                .ToList();
        }

        private void SetModel(ITransformer model)
        {
            var engine = _ml.Model.CreatePredictionEngine<IntentData, IntentPrediction>(model);
            lock (_predictLock)
            {
                _engine?.Dispose();
                _engine = engine;
            }
        }

        private class ScoredRow
        {
            public string Label { get; set; } = string.Empty;
            public string PredictedLabel { get; set; } = string.Empty;
        }
    }
}
