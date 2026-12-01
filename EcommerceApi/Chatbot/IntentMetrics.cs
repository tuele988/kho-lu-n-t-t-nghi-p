using System.Text;

namespace EcommerceApi.Chatbot
{
    // Tính chỉ số đánh giá phân loại đa lớp từ danh sách (nhãn thật, nhãn dự đoán)
    public static class IntentMetrics
    {
        // Precision = đoán là X và đúng là X / số lần đoán là X
        // Recall    = đoán đúng X / số câu thật sự là X
        // F1        = trung bình điều hoà của Precision và Recall
        // Macro     = trung bình cộng các ý định (ý định ít câu quan trọng như ý định nhiều câu)
        public static EvalMetrics Compute(IReadOnlyList<(string Actual, string Predicted)> rows)
        {
            var intents = rows.Select(r => r.Actual).Distinct().OrderBy(l => l).ToList();
            var perIntent = intents.Select(intent =>
            {
                var tp = rows.Count(r => r.Actual == intent && r.Predicted == intent);
                var predicted = rows.Count(r => r.Predicted == intent);
                var support = rows.Count(r => r.Actual == intent);
                var precision = predicted == 0 ? 0 : (double)tp / predicted;
                var recall = support == 0 ? 0 : (double)tp / support;
                var f1 = precision + recall == 0 ? 0 : 2 * precision * recall / (precision + recall);
                return new IntentMetric(intent, support, Round(precision), Round(recall), Round(f1));
            }).ToList();

            return new EvalMetrics(
                Samples: rows.Count,
                Accuracy: Round(rows.Count == 0 ? 0 : (double)rows.Count(r => r.Actual == r.Predicted) / rows.Count),
                MacroPrecision: Round(perIntent.Average(m => m.Precision)),
                MacroRecall: Round(perIntent.Average(m => m.Recall)),
                MacroF1: Round(perIntent.Average(m => m.F1)),
                PerIntent: perIntent);
        }

        // Ma trận nhầm lẫn: hàng = ý định thật, cột = ý định dự đoán, kèm recall từng hàng
        public static string FormatConfusionMatrix(IReadOnlyList<(string Actual, string Predicted)> rows)
        {
            var labels = rows.Select(r => r.Actual).Concat(rows.Select(r => r.Predicted)).Distinct().OrderBy(l => l).ToList();
            var width = Math.Max(labels.Max(l => l.Length) + 6, 20);
            var sb = new StringBuilder();
            sb.Append("thực tế \\ dự đoán".PadRight(width));
            for (var i = 0; i < labels.Count; i++) sb.Append($"{i,5}");
            sb.AppendLine("   recall");
            for (var i = 0; i < labels.Count; i++)
            {
                var actual = rows.Where(r => r.Actual == labels[i]).ToList();
                sb.Append($"{i}. {labels[i]}".PadRight(width));
                foreach (var predicted in labels)
                    sb.Append($"{actual.Count(r => r.Predicted == predicted),5}");
                var recall = actual.Count == 0 ? 0 : (double)actual.Count(r => r.Predicted == labels[i]) / actual.Count;
                sb.AppendLine($"   {recall:P0}");
            }
            return sb.ToString();
        }

        private static double Round(double value) => Math.Round(value, 4);
    }
}
