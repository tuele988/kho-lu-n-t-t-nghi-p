using Microsoft.ML.Data;

namespace EcommerceApi.Chatbot
{
    // Một dòng dữ liệu huấn luyện: câu khách hỏi (đã chuẩn hoá) + nhãn ý định
    public class IntentData
    {
        public string Text { get; set; } = string.Empty;
        public string Label { get; set; } = string.Empty;

        // Trọng số cân bằng lớp: ý định ít câu được tăng trọng số để không bị ý định nhiều câu lấn át
        public float Weight { get; set; } = 1f;
    }

    // Kết quả ML.NET trả về: nhãn dự đoán + xác suất của từng nhãn
    public class IntentPrediction
    {
        [ColumnName("PredictedLabel")]
        public string Intent { get; set; } = string.Empty;

        public float[] Score { get; set; } = Array.Empty<float>();
    }

    public record IntentResult(string Intent, float Confidence);

    // Chỉ số của một ý định: Support = số câu thật sự thuộc ý định đó
    public record IntentMetric(string Intent, int Support, double Precision, double Recall, double F1);

    // Chỉ số đánh giá trên một tập câu: Accuracy + Precision/Recall/F1 trung bình cộng theo ý định (macro)
    public record EvalMetrics(
        int Samples,
        double Accuracy,
        double MacroPrecision,
        double MacroRecall,
        double MacroF1,
        IReadOnlyList<IntentMetric> PerIntent);

    // Báo cáo đánh giá mô hình - dùng cho chương thực nghiệm của báo cáo
    //   CrossValidation: k-fold trên dữ liệu train (mỗi câu được dự đoán đúng 1 lần khi nằm trong fold kiểm tra)
    //   IndependentTest: tập kiểm tra độc lập Data/eval_thuc_te.tsv (câu kiểu khách thật, không dùng để train)
    public record TrainingReport(
        int Samples,
        int Intents,
        int Folds,
        double MicroAccuracy,
        double MacroAccuracy,
        double LogLoss,
        EvalMetrics CrossValidation,
        EvalMetrics? IndependentTest,
        string ConfusionMatrix,
        DateTime TrainedAt,
        int FeedbackSamples = 0); // số câu do admin gán nhãn từ chat thật được train thêm

    // Trung bình ± độ lệch chuẩn của một chỉ số qua nhiều lần chạy (mỗi lần một seed khác nhau)
    public record MeanStd(double Mean, double Std)
    {
        public static MeanStd Of(IReadOnlyCollection<double> values)
        {
            var mean = values.Average();
            var std = Math.Sqrt(values.Sum(v => (v - mean) * (v - mean)) / values.Count);
            return new MeanStd(Math.Round(mean, 4), Math.Round(std, 4));
        }
    }

    // Một dòng trong bảng so sánh thuật toán / thử bỏ bước tiền xử lý
    public record BenchmarkRow(
        string Group,
        string Name,
        int Runs,
        MeanStd CvAccuracy,
        MeanStd CvMacroF1,
        MeanStd? TestAccuracy,
        MeanStd? TestMacroF1,
        double TrainSeconds);
}
