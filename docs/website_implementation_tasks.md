# Task triển khai website: Ohio Community Health Risk Prioritization Dashboard

## 1. Mục tiêu website

Xây dựng dashboard hỗ trợ nhà quản lý y tế cộng đồng ưu tiên county có gánh nặng sức khỏe cao ở Ohio. Website dùng kết quả thật đã tạo trong nghiên cứu, không mô phỏng dữ liệu và không diễn giải kết quả như nguy cơ sức khỏe cá nhân hay quan hệ nhân quả.

Tên ứng dụng đề xuất: **Ohio Community Health Risk Prioritization Dashboard**.

Thông điệp cần giữ nhất quán:

- Đây là dashboard hỗ trợ quyết định ở cấp county.
- Output chính là health burden ranking, risk prioritization và model interpretation.
- Không ghi là dự đoán cá nhân hoặc dự đoán county nào “sẽ bị bệnh”.
- Luôn hiển thị cảnh báo: kết quả là predictive associations at county level, not causal relationships or individual health risk.

## 2. Dữ liệu đầu vào hiện có

Các file đủ để triển khai dashboard:

- `results/sathealth_county_chr_risk_map_latest.geojson`: geometry Ohio county và observed risk/rank cho 6 outcome.
- `results/sathealth_county_chr_risk_rankings_latest.csv`: ranking theo observed value, 528 dòng = 88 county x 6 outcome.
- `results/sathealth_county_chr_final_model_predicted_risk_rankings.csv`: actual/predicted value, predicted rank, actual rank, percentile, Top 10/20%.
- `results/sathealth_county_chr_ablation_best_by_target.csv`: model tốt nhất, RMSE, R2, Pearson, Spearman theo target.
- `results/sathealth_county_chr_all_modalities_group_permutation_importance_summary.csv`: group permutation importance.
- `reports/model_card_chr_county.md`: thông tin mô hình và cảnh báo diễn giải.
- `reports/chr_ablation_and_shuffle.md`: kết quả ablation và label-shuffle.
- `reports/chr_explainability_and_prediction_outputs.md`: diễn giải importance và output ứng dụng.

Lưu ý join dữ liệu:

- GeoJSON có `properties.GEOID` và `properties.NAME`.
- CSV ranking dùng `county_fips`.
- Khi dựng web-ready data, join bằng `GEOID == county_fips`.

## 3. Hướng kỹ thuật đề xuất

Triển khai dạng static dashboard để dễ demo và publish:

- Frontend: React + Vite + TypeScript.
- Map: render GeoJSON trực tiếp bằng thư viện bản đồ hoặc SVG path.
- Chart/table: dùng thư viện nhẹ hoặc component tự viết nếu muốn giảm dependency.
- Data: copy các file web-ready vào `public/data/`.
- Không cần backend ở phiên bản đầu vì toàn bộ dữ liệu dashboard đã được tính sẵn.

Nếu môi trường không thuận lợi cho npm, có thể triển khai fallback bằng static HTML/CSS/JS, nhưng React + Vite phù hợp hơn để quản lý state theo selected outcome, selected county và selected map mode.

## 4. Task triển khai chi tiết

### Phase 0. Chuẩn bị cấu trúc website

- [ ] Tạo thư mục ứng dụng, ví dụ `web/`.
- [ ] Khởi tạo Vite React TypeScript.
- [ ] Cấu hình script `dev`, `build`, `preview`.
- [ ] Thiết kế layout dashboard một màn hình chính, không làm landing page marketing.
- [ ] Tạo theme giao diện nghiêm túc, phù hợp dashboard y tế cộng đồng.

Tiêu chí hoàn thành:

- Chạy được dev server local.
- Có layout gồm header, selector outcome, bản đồ, KPI, ranking table và panel giải thích.

### Phase 1. Tạo web-ready data

- [ ] Viết script build data, ví dụ `scripts/build_dashboard_data.py`.
- [ ] Đọc GeoJSON observed map.
- [ ] Đọc observed ranking CSV.
- [ ] Đọc final predicted ranking CSV.
- [ ] Đọc ablation best-by-target CSV.
- [ ] Đọc permutation importance summary CSV.
- [ ] Join county name từ GeoJSON vào ranking/prediction.
- [ ] Tạo `web/public/data/dashboard_data.json`.
- [ ] Tạo `web/public/data/ohio_counties.geojson`.
- [ ] Chuẩn hóa outcome metadata:
  - label hiển thị.
  - đơn vị đo.
  - `lower_is_risk`.
  - format số.
  - mô hình tốt nhất.
  - metrics RMSE, R2, Pearson, Spearman.

Tiêu chí hoàn thành:

- Một file JSON đủ phục vụ toàn dashboard.
- Không tính lại model trong frontend.
- Không có county thiếu tên hoặc thiếu FIPS sau join.

### Phase 2. Màn hình tổng quan gánh nặng sức khỏe

- [ ] Tạo outcome selector cho 6 target:
  - Adult obesity.
  - Diabetes prevalence.
  - Poor or fair health.
  - Frequent physical distress.
  - Life expectancy.
  - Premature age-adjusted mortality.
- [ ] Tạo KPI cards:
  - Tổng county: 88.
  - Số health outcomes: 6.
  - County rủi ro cao nhất theo outcome đang chọn.
  - Số county Top 10%.
  - Best model.
  - RMSE, R2, Pearson, Spearman.
- [ ] Khi đổi outcome, toàn bộ map/table/chart cập nhật theo.

Tiêu chí hoàn thành:

- Outcome selector là state trung tâm của dashboard.
- KPI lấy từ dữ liệu thật, không hard-code trừ các hằng số đã kiểm chứng.

### Phase 3. Bản đồ ưu tiên sức khỏe

- [ ] Render bản đồ Ohio theo county từ GeoJSON.
- [ ] Tô màu theo 4 nhóm:
  - Low risk.
  - Moderate risk.
  - High risk.
  - Critical priority.
- [ ] Tạo map mode switch:
  - Observed Risk Map.
  - Predicted Risk Map.
  - Prediction Error Map.
- [ ] Tooltip/side panel khi hover hoặc click county:
  - County name.
  - Observed value.
  - Predicted value.
  - Risk rank.
  - Risk percentile.
  - Priority group.
  - Prediction error.
- [ ] Với life expectancy, đảm bảo logic risk dùng `lower_is_risk = true`.

Tiêu chí hoàn thành:

- Map là phần nổi bật nhất của dashboard.
- Không đảo ngược sai hướng rủi ro đối với life expectancy.
- Prediction error map dùng `predicted_value - actual_value` và giải thích rõ đây là sai lệch mô hình.

### Phase 4. Bảng xếp hạng county

- [ ] Tạo ranking table theo selected outcome.
- [ ] Cột cần có:
  - Rank.
  - County.
  - Observed risk.
  - Predicted risk.
  - Risk percentile.
  - Priority.
- [ ] Thêm search county.
- [ ] Thêm filter priority group.
- [ ] Thêm filter Top 10%, Top 20%, All.
- [ ] Thêm sort theo observed risk, predicted risk, percentile và rank.
- [ ] Thêm nút download CSV cho bảng đang lọc.
- [ ] Click một county để mở county detail panel.

Tiêu chí hoàn thành:

- Bảng thể hiện rõ output ứng dụng là ranking.
- Filter/sort không làm thay đổi dữ liệu gốc.

### Phase 5. Màn hình chi tiết county

- [ ] Tạo county detail panel/drawer.
- [ ] Hiển thị risk rank của county cho cả 6 outcome.
- [ ] Hiển thị observed vs predicted cho outcome đang chọn.
- [ ] So sánh county với trung bình Ohio.
- [ ] Hiển thị priority group.
- [ ] Tạo bar chart hoặc radar chart so sánh county với Ohio average.
- [ ] Thêm cảnh báo bắt buộc:
  - `The results represent predictive associations at the county level and should not be interpreted as causal relationships or individual health risk.`

Tiêu chí hoàn thành:

- Chọn county từ map hoặc table đều mở cùng detail panel.
- Các giá trị so sánh trung bình Ohio được tính từ dataset đã load, không nhập tay.

### Phase 6. Màn hình giải thích mô hình

- [ ] Tạo panel Explainability.
- [ ] Hiển thị group permutation importance theo outcome đang chọn.
- [ ] Nhóm feature chính:
  - SDI/SDoH.
  - Environment.
  - Satellite image embeddings.
  - Climate/air/greenery/landcover nếu cần chi tiết hơn.
- [ ] Tạo chart importance theo `delta_rmse_mean`.
- [ ] Thêm thông điệp nghiên cứu:
  - SDI/SDoH là nhóm đặc trưng ổn định nhất ở 5/6 health outcomes.
  - Image embeddings không tạo cải thiện nhất quán ở cấp county.
  - Multimodal không được claim là luôn tốt hơn.

Tiêu chí hoàn thành:

- Explainability gắn với outcome đang chọn.
- Không diễn giải importance như quan hệ nhân quả.

### Phase 7. Validation và kiểm thử đúng đắn

- [ ] Kiểm tra đủ 88 county trên map.
- [ ] Kiểm tra đủ 6 outcomes.
- [ ] Kiểm tra mỗi outcome có đúng 88 dòng ranking.
- [ ] Kiểm tra Top 10% tương ứng khoảng 9 county.
- [ ] Kiểm tra county name join đúng theo FIPS.
- [ ] Kiểm tra life expectancy xếp rủi ro theo giá trị thấp hơn là rủi ro cao hơn.
- [ ] Kiểm tra metrics trên UI khớp `sathealth_county_chr_ablation_best_by_target.csv`.
- [ ] Kiểm tra tooltip map khớp bảng ranking.
- [ ] Kiểm tra predicted/observed values khớp CSV prediction.
- [ ] Kiểm tra download CSV chỉ xuất dữ liệu đang filter.

Tiêu chí hoàn thành:

- Không có data leakage mới ở tầng dashboard.
- Không có dữ liệu giả lập.
- Không có claim vượt quá kết quả nghiên cứu.

### Phase 8. Build và đóng gói demo

- [ ] Chạy lint/typecheck nếu dùng TypeScript.
- [ ] Chạy production build.
- [ ] Chạy preview local.
- [ ] Kiểm tra responsive desktop/tablet/mobile.
- [ ] Chụp screenshot các màn hình chính để đưa vào báo cáo nếu cần.
- [ ] Viết README ngắn hướng dẫn chạy dashboard.

Tiêu chí hoàn thành:

- Có URL local để demo.
- Có build production.
- Dashboard chạy được chỉ từ dữ liệu thật đã chuẩn bị.

## 5. Thứ tự ưu tiên triển khai

1. Data preparation: bắt buộc làm trước để tránh join sai và đảo chiều risk.
2. Outcome selector + KPI tổng quan.
3. Bản đồ observed risk.
4. Ranking table.
5. Predicted risk và prediction error map.
6. County detail panel.
7. Explainability panel.
8. Download CSV, responsive polish và production build.

## 6. Rủi ro cần kiểm soát

- Sai hướng rủi ro của `chr_life_expectancy`: giá trị thấp hơn mới là rủi ro cao hơn.
- Nhầm `actual_risk_rank` và `predicted_risk_rank`.
- Dùng final-fit prediction như performance estimate. UI phải ghi rõ performance lấy từ holdout metrics.
- Diễn giải dashboard như dự báo nguy cơ cá nhân. Đây là county-level decision support.
- Claim multimodal tốt hơn mọi baseline. Kết quả thực tế cho thấy SDI/SDoH thắng 5/6 outcome.

## 7. Definition of Done

Website được xem là hoàn thành khi:

- Người dùng chọn được 1 trong 6 health outcomes.
- Dashboard hiển thị KPI, map, ranking table, county detail và explainability.
- Dữ liệu map/table/detail khớp các CSV/GeoJSON đã tạo.
- Có cảnh báo non-causal, county-level ở vị trí dễ thấy.
- Có thể chạy local và build production.
- Không có dữ liệu giả lập hoặc claim sai với kết quả nghiên cứu.
