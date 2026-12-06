import { ExamMeta, LessonMeta, TopicMeta } from '../types/curriculum';

export const IMPORTED_TOPICS: TopicMeta[] = [
  // =========================================================================
  // TOÁN 4 – TẬP 1
  // =========================================================================
  {
    id: 'toan_sgk_cd1',
    subjectId: 'toan',
    order: 1,
    title: 'Chủ đề 1: Ôn tập và bổ sung',
    description: 'Ôn tập các phép tính trong phạm vi 100 000, số chẵn – số lẻ, biểu thức chứa chữ và giải bài toán có ba bước tính.',
  },
  {
    id: 'toan_sgk_cd2',
    subjectId: 'toan',
    order: 2,
    title: 'Chủ đề 2: Góc và đơn vị đo góc',
    description: 'Nhận diện góc nhọn, góc vuông, góc tù, góc bẹt qua hình vẽ trực quan.',
  },
  {
    id: 'toan_sgk_cd3',
    subjectId: 'toan',
    order: 3,
    title: 'Chủ đề 3: Số có nhiều chữ số',
    description: 'Hàng và lớp, đọc viết các số trong phạm vi lớp triệu, so sánh, sắp xếp và làm tròn số.',
  },
  {
    id: 'toan_sgk_cd4',
    subjectId: 'toan',
    order: 4,
    title: 'Chủ đề 4: Một số đơn vị đo đại lượng',
    description: 'Đổi đơn vị đo khối lượng (yến, tạ, tấn), diện tích (dm², m²) và thời gian (giờ, phút, giây).',
  },
  {
    id: 'toan_sgk_cd5',
    subjectId: 'toan',
    order: 5,
    title: 'Chủ đề 5: Phép cộng và phép trừ',
    description: 'Thực hành đặt tính và tính phép cộng, phép trừ các số có nhiều chữ số.',
  },
  {
    id: 'toan_sgk_cd7',
    subjectId: 'toan',
    order: 6,
    title: 'Chủ đề 7: Ôn tập tổng hợp',
    description: 'Ôn tập chung gồm tính bằng cách thuận tiện và thống kê kiểm đếm.',
  },

  // =========================================================================
  // TIẾNG VIỆT 4
  // =========================================================================
  {
    id: 'tv_hk1_cd1',
    subjectId: 'tieng_viet',
    order: 1,
    title: 'Chuyên đề 1: Đọc hiểu văn bản truyện kể',
    description: 'Đọc hiểu các câu chuyện giàu ý nghĩa và trả lời câu hỏi về nhân vật, chi tiết, bài học cuộc sống.',
  },
  {
    id: 'tv_hk1_cd2',
    subjectId: 'tieng_viet',
    order: 2,
    title: 'Chuyên đề 2: Kiến thức Tiếng Việt – Từ loại, Dấu câu & Nhân hóa',
    description: 'Nhận diện danh từ, động từ, tính từ, công dụng dấu gạch ngang và thực hành đặt câu có biện pháp nhân hóa.',
  },
  {
    id: 'tv_hk1_cd3',
    subjectId: 'tieng_viet',
    order: 3,
    title: 'Chuyên đề 3: Tập làm văn',
    description: 'Thực hành viết bài văn thuật lại sự việc, tả cây cối và tả con vật.',
  },

  // =========================================================================
  // KHOA HỌC 4
  // =========================================================================
  {
    id: 'kh_sgk_cd1',
    subjectId: 'khoa_hoc',
    order: 1,
    title: 'Chủ đề 1: Chất',
    description: 'Tính chất và sự chuyển thể của nước, bảo vệ nguồn nước, không khí, bảo vệ bầu không khí trong lành và gió, bão.',
  },
  {
    id: 'kh_sgk_cd2',
    subjectId: 'khoa_hoc',
    order: 2,
    title: 'Chủ đề 2: Năng lượng',
    description: 'Ánh sáng và sự truyền ánh sáng, âm thanh và chống tiếng ồn, nhiệt độ, sự truyền nhiệt và vật dẫn nhiệt tốt – kém.',
  },
  {
    id: 'kh_sgk_cd3',
    subjectId: 'khoa_hoc',
    order: 3,
    title: 'Chủ đề 3: Thực vật và động vật',
    description: 'Thực vật cần gì để sống, động vật cần gì để sống và cách chăm sóc cây trồng, vật nuôi.',
  },

  // =========================================================================
  // LỊCH SỬ VÀ ĐỊA LÍ 4
  // =========================================================================
  {
    id: 'lsdl_sgk_cd0',
    subjectId: 'lich_su_dia_li',
    order: 1,
    title: 'Mở đầu',
    description: 'Làm quen với phương tiện học tập môn Lịch sử và Địa lí (bản đồ, biểu đồ, bảng số liệu, trục thời gian, hiện vật).',
  },
  {
    id: 'lsdl_sgk_cd1',
    subjectId: 'lich_su_dia_li',
    order: 2,
    title: 'Chủ đề 1: Địa phương em (Tỉnh, Thành phố)',
    description: 'Thiên nhiên, con người, bản đồ hành chính năm 2025 và lịch sử, văn hóa truyền thống Thành phố Hồ Chí Minh.',
  },
  {
    id: 'lsdl_sgk_cd2',
    subjectId: 'lich_su_dia_li',
    order: 3,
    title: 'Chủ đề 2: Trung du và miền núi phía Bắc',
    description: 'Thiên nhiên, dân cư, hoạt động sản xuất ở vùng Trung du và miền núi phía Bắc; Đền Hùng và lễ giỗ Tổ Hùng Vương.',
  },
  {
    id: 'lsdl_sgk_cd3',
    subjectId: 'lich_su_dia_li',
    order: 4,
    title: 'Chủ đề 3: Đồng bằng Bắc Bộ',
    description: 'Thiên nhiên, dân cư, văn hóa Đồng bằng Bắc Bộ, sông Hồng và văn minh sông Hồng, Thăng Long – Hà Nội và Văn Miếu – Quốc Tử Giám.',
  },

  // =========================================================================
  // CÔNG NGHỆ 4
  // =========================================================================
  {
    id: 'cn_sgk_p1',
    subjectId: 'cong_nghe',
    order: 1,
    title: 'Phần Một: Công nghệ và đời sống',
    description: 'Trọn bộ 6 bài học về hoa, cây cảnh: lợi ích, các loài phổ biến, vật liệu – dụng cụ, gieo hạt, trồng và chăm sóc trong chậu.',
  },
];

export const IMPORTED_LESSONS: LessonMeta[] = [
  // =========================================================================
  // TOÁN 4 – TẬP 1
  // =========================================================================
  {
    id: 'toan_sgk_b2',
    subjectId: 'toan',
    topicId: 'toan_sgk_cd1',
    order: 1,
    title: 'Bài 2. Ôn tập các phép tính trong phạm vi 100 000',
    summary: 'Luyện phép nhân và phép chia số có nhiều chữ số trong phạm vi 100 000.',
    estimatedMinutes: 20,
  },
  {
    id: 'toan_sgk_b3',
    subjectId: 'toan',
    topicId: 'toan_sgk_cd1',
    order: 2,
    title: 'Bài 3. Số chẵn, số lẻ',
    summary: 'Nhận biết nhanh số chẵn và số lẻ dựa vào chữ số tận cùng hàng đơn vị.',
    estimatedMinutes: 5,
  },
  {
    id: 'toan_sgk_b4',
    subjectId: 'toan',
    topicId: 'toan_sgk_cd1',
    order: 3,
    title: 'Bài 4. Biểu thức chứa chữ',
    summary: 'Thay giá trị của chữ vào biểu thức và tính theo đúng thứ tự thực hiện phép tính.',
    estimatedMinutes: 6,
  },
  {
    id: 'toan_sgk_b5',
    subjectId: 'toan',
    topicId: 'toan_sgk_cd1',
    order: 4,
    title: 'Bài 5. Giải bài toán có ba bước tính',
    summary: 'Giải bài toán có lời văn tính diện tích hình chữ nhật, hình vuông và phần còn lại.',
    estimatedMinutes: 25,
  },
  {
    id: 'toan_sgk_b8',
    subjectId: 'toan',
    topicId: 'toan_sgk_cd2',
    order: 5,
    title: 'Bài 8. Góc nhọn, góc tù, góc bẹt',
    summary: 'Quan sát hình vẽ góc hình học để phân biệt chính xác góc nhọn, góc vuông, góc tù và góc bẹt.',
    estimatedMinutes: 12,
  },
  {
    id: 'toan_sgk_b11',
    subjectId: 'toan',
    topicId: 'toan_sgk_cd3',
    order: 6,
    title: 'Bài 11. Hàng và lớp',
    summary: 'Xác định chính xác giá trị của từng chữ số theo hàng và lớp trong số có nhiều chữ số.',
    estimatedMinutes: 12,
  },
  {
    id: 'toan_sgk_b12',
    subjectId: 'toan',
    topicId: 'toan_sgk_cd3',
    order: 7,
    title: 'Bài 12. Các số trong phạm vi lớp triệu',
    summary: 'Đọc và viết chính xác các số có bảy chữ số trong phạm vi lớp triệu.',
    estimatedMinutes: 12,
  },
  {
    id: 'toan_sgk_b14',
    subjectId: 'toan',
    topicId: 'toan_sgk_cd3',
    order: 8,
    title: 'Bài 14. So sánh các số có nhiều chữ số',
    summary: 'So sánh từng hàng từ trái sang phải để chọn phép so sánh đúng.',
    estimatedMinutes: 12,
  },
  {
    id: 'toan_sgk_b16',
    subjectId: 'toan',
    topicId: 'toan_sgk_cd3',
    order: 9,
    title: 'Bài 16. Luyện tập chung (Sắp xếp & Làm tròn số)',
    summary: 'Sắp xếp dãy 4 số có sáu chữ số theo thứ tự từ bé đến lớn và làm tròn số đến hàng nghìn.',
    estimatedMinutes: 15,
  },
  {
    id: 'toan_sgk_b21',
    subjectId: 'toan',
    topicId: 'toan_sgk_cd4',
    order: 10,
    title: 'Bài 21. Luyện tập chung (Đổi đơn vị đo đại lượng)',
    summary: 'Tổng hợp đổi đơn vị diện tích (m², dm²), khối lượng (tạ, kg) và thời gian (giờ, phút).',
    estimatedMinutes: 15,
  },
  {
    id: 'toan_sgk_b22',
    subjectId: 'toan',
    topicId: 'toan_sgk_cd5',
    order: 11,
    title: 'Bài 22. Phép cộng các số có nhiều chữ số',
    summary: 'Thực hành phép cộng các số có sáu chữ số có nhớ và không nhớ.',
    estimatedMinutes: 15,
  },
  {
    id: 'toan_sgk_b23',
    subjectId: 'toan',
    topicId: 'toan_sgk_cd5',
    order: 12,
    title: 'Bài 23. Phép trừ các số có nhiều chữ số',
    summary: 'Thực hành phép trừ các số có sáu chữ số có nhớ sang hàng liền kề.',
    estimatedMinutes: 15,
  },
  {
    id: 'toan_sgk_b37',
    subjectId: 'toan',
    topicId: 'toan_sgk_cd7',
    order: 13,
    title: 'Bài 37. Ôn tập chung (Tính thuận tiện & Thống kê kiểm đếm)',
    summary: 'Luyện tính bằng cách thuận tiện và đọc bảng kiểm đếm xác suất.',
    estimatedMinutes: 20,
  },

  // =========================================================================
  // TIẾNG VIỆT 4
  // =========================================================================
  {
    id: 'tv_hk1_b1',
    subjectId: 'tieng_viet',
    topicId: 'tv_hk1_cd1',
    order: 1,
    title: 'Bài 1. Trắc nghiệm đọc hiểu truyện kể',
    summary: 'Đọc văn bản và trả lời các câu hỏi trắc nghiệm tìm chi tiết, ý nghĩa nhân vật.',
    estimatedMinutes: 15,
  },
  {
    id: 'tv_hk1_b2',
    subjectId: 'tieng_viet',
    topicId: 'tv_hk1_cd1',
    order: 2,
    title: 'Bài 2. Tự luận đọc hiểu – Bài học & Ứng xử',
    summary: 'Trả lời các câu hỏi tự luận phân tích nội dung truyện, nêu bài học và cách ứng xử.',
    estimatedMinutes: 20,
  },
  {
    id: 'tv_hk1_b3',
    subjectId: 'tieng_viet',
    topicId: 'tv_hk1_cd2',
    order: 3,
    title: 'Bài 3. Từ loại, Dấu gạch ngang & Biện pháp nhân hóa',
    summary: 'Phân biệt danh từ, động từ, tính từ, dấu câu và câu có hình ảnh nhân hóa.',
    estimatedMinutes: 10,
  },
  {
    id: 'tv_hk1_b4',
    subjectId: 'tieng_viet',
    topicId: 'tv_hk1_cd2',
    order: 4,
    title: 'Bài 4. Thực hành đặt câu & Viết câu nhân hóa',
    summary: 'Thực hành đặt câu đúng ngữ pháp, đúng nghĩa và tả đồ vật bằng biện pháp nhân hóa.',
    estimatedMinutes: 15,
  },
  {
    id: 'tv_hk1_b5',
    subjectId: 'tieng_viet',
    topicId: 'tv_hk1_cd3',
    order: 5,
    title: 'Bài 5. Luyện viết bài văn',
    summary: 'Viết bài văn thuật lại sự việc, tả cây cối, tả con vật kèm bài tham khảo.',
    estimatedMinutes: 30,
  },

  // =========================================================================
  // KHOA HỌC 4
  // =========================================================================
  {
    id: 'kh_sgk_b1',
    subjectId: 'khoa_hoc',
    topicId: 'kh_sgk_cd1',
    order: 1,
    title: 'Bài 1. Tính chất của nước và nước với cuộc sống',
    summary: 'Tìm hiểu nước không màu, không mùi, không vị, không có hình dạng nhất định và tính hòa tan, thấm qua.',
    estimatedMinutes: 10,
  },
  {
    id: 'kh_sgk_b2',
    subjectId: 'khoa_hoc',
    topicId: 'kh_sgk_cd1',
    order: 2,
    title: 'Bài 2. Sự chuyển thể của nước và vòng tuần hoàn của nước trong tự nhiên',
    summary: 'Nhận biết các quá trình nóng chảy, đông đặc, bay hơi, ngưng tụ qua sơ đồ và tình huống thực tế.',
    estimatedMinutes: 10,
  },
  {
    id: 'kh_sgk_b3',
    subjectId: 'khoa_hoc',
    topicId: 'kh_sgk_cd1',
    order: 3,
    title: 'Bài 3. Sự ô nhiễm và bảo vệ nguồn nước. Một số cách làm sạch nước',
    summary: 'Đề xuất hành động thiết thực giữ sạch hồ, sông và bảo vệ nguồn nước sinh hoạt.',
    estimatedMinutes: 8,
  },
  {
    id: 'kh_sgk_b4',
    subjectId: 'khoa_hoc',
    topicId: 'kh_sgk_cd1',
    order: 4,
    title: 'Bài 4. Không khí có ở đâu? Tính chất và thành phần của không khí',
    summary: 'Nhận biết sự tồn tại của không khí, hình dạng trong vật chứa và tỉ lệ khí ni-tơ, ô-xi.',
    estimatedMinutes: 10,
  },
  {
    id: 'kh_sgk_b5',
    subjectId: 'khoa_hoc',
    topicId: 'kh_sgk_cd1',
    order: 5,
    title: 'Bài 5. Vai trò của không khí và bảo vệ bầu không khí trong lành',
    summary: 'Giải thích tác hại của khói bụi khi đốt rác, lá cây và đề xuất việc làm bảo vệ không khí sạch.',
    estimatedMinutes: 8,
  },
  {
    id: 'kh_sgk_b6',
    subjectId: 'khoa_hoc',
    topicId: 'kh_sgk_cd1',
    order: 6,
    title: 'Bài 6. Gió, bão và phòng chống bão',
    summary: 'Nhận biết tác hại của gió bão mạnh và các biện pháp ứng xử an toàn khi có bão.',
    estimatedMinutes: 8,
  },
  {
    id: 'kh_sgk_b8',
    subjectId: 'khoa_hoc',
    topicId: 'kh_sgk_cd2',
    order: 7,
    title: 'Bài 8. Ánh sáng và sự truyền ánh sáng',
    summary: 'Phân biệt vật tự phát sáng với vật được chiếu sáng, sự truyền thẳng ánh sáng và sự tạo bóng.',
    estimatedMinutes: 12,
  },
  {
    id: 'kh_sgk_b9',
    subjectId: 'khoa_hoc',
    topicId: 'kh_sgk_cd2',
    order: 8,
    title: 'Bài 9. Vai trò của ánh sáng',
    summary: 'Hiểu vai trò của ánh sáng đối với sinh vật và cách bảo vệ đôi mắt khi học tập.',
    estimatedMinutes: 6,
  },
  {
    id: 'kh_sgk_b10',
    subjectId: 'khoa_hoc',
    topicId: 'kh_sgk_cd2',
    order: 9,
    title: 'Bài 10. Âm thanh và sự truyền âm thanh',
    summary: 'Xác định vật rung động phát ra âm thanh và con đường truyền âm qua các môi trường.',
    estimatedMinutes: 8,
  },
  {
    id: 'kh_sgk_b11',
    subjectId: 'khoa_hoc',
    topicId: 'kh_sgk_cd2',
    order: 10,
    title: 'Bài 11. Âm thanh trong cuộc sống',
    summary: 'Ứng dụng của âm thanh và biện pháp giảm tiếng ồn, bảo vệ thính giác trong sinh hoạt.',
    estimatedMinutes: 8,
  },
  {
    id: 'kh_sgk_b12',
    subjectId: 'khoa_hoc',
    topicId: 'kh_sgk_cd2',
    order: 11,
    title: 'Bài 12. Nhiệt độ và sự truyền nhiệt',
    summary: 'Xác định chiều truyền nhiệt từ vật nóng sang vật lạnh và giải thích sự tăng, giảm nhiệt độ.',
    estimatedMinutes: 8,
  },
  {
    id: 'kh_sgk_b13',
    subjectId: 'khoa_hoc',
    topicId: 'kh_sgk_cd2',
    order: 12,
    title: 'Bài 13. Vật dẫn nhiệt tốt, vật dẫn nhiệt kém',
    summary: 'So sánh tính dẫn nhiệt của gỗ, nhựa và kim loại để chọn dụng cụ nhà bếp an toàn.',
    estimatedMinutes: 8,
  },
  {
    id: 'kh_sgk_b15',
    subjectId: 'khoa_hoc',
    topicId: 'kh_sgk_cd3',
    order: 13,
    title: 'Bài 15. Thực vật cần gì để sống?',
    summary: 'Xác định các yếu tố nước, chất khoáng, không khí, ánh sáng, nhiệt độ và vai trò của rễ, lá.',
    estimatedMinutes: 8,
  },
  {
    id: 'kh_sgk_b16',
    subjectId: 'khoa_hoc',
    topicId: 'kh_sgk_cd3',
    order: 14,
    title: 'Bài 16. Động vật cần gì để sống?',
    summary: 'Phân tích nhu cầu thức ăn, nước, không khí, ánh sáng, nhiệt độ và trao đổi chất ở động vật.',
    estimatedMinutes: 15,
  },
  {
    id: 'kh_sgk_b17',
    subjectId: 'khoa_hoc',
    topicId: 'kh_sgk_cd3',
    order: 15,
    title: 'Bài 17. Chăm sóc cây trồng, vật nuôi',
    summary: 'Vận dụng kiến thức nhu cầu sống để chăm sóc cây trồng và vật nuôi đúng khoa học.',
    estimatedMinutes: 6,
  },

  // =========================================================================
  // LỊCH SỬ VÀ ĐỊA LÍ 4
  // =========================================================================
  {
    id: 'lsdl_sgk_b1',
    subjectId: 'lich_su_dia_li',
    topicId: 'lsdl_sgk_cd0',
    order: 1,
    title: 'Bài 1. Làm quen với phương tiện học tập môn Lịch sử và Địa lí',
    summary: 'Nhận diện bản đồ, trục thời gian, biểu đồ, bảng số liệu và hiện vật lịch sử.',
    estimatedMinutes: 10,
  },
  {
    id: 'lsdl_sgk_b2',
    subjectId: 'lich_su_dia_li',
    topicId: 'lsdl_sgk_cd1',
    order: 2,
    title: 'Bài 2. Thiên nhiên và con người ở địa phương em',
    summary: 'Quan sát bản đồ hành chính Việt Nam 2025 xác định vị trí và tìm hiểu hoạt động kinh tế TP. Hồ Chí Minh.',
    estimatedMinutes: 15,
  },
  {
    id: 'lsdl_sgk_b3',
    subjectId: 'lich_su_dia_li',
    topicId: 'lsdl_sgk_cd1',
    order: 3,
    title: 'Bài 3. Lịch sử và văn hóa truyền thống địa phương em',
    summary: 'Tìm hiểu ẩm thực cơm tấm, lễ hội Tết Trung thu và nét đẹp truyền thống của địa phương.',
    estimatedMinutes: 8,
  },
  {
    id: 'lsdl_sgk_b4',
    subjectId: 'lich_su_dia_li',
    topicId: 'lsdl_sgk_cd2',
    order: 4,
    title: 'Bài 4. Thiên nhiên vùng Trung du và miền núi phía Bắc',
    summary: 'Đặc điểm địa hình đồi núi và biện pháp trồng rừng, phòng chống sạt lở đất, cháy rừng.',
    estimatedMinutes: 10,
  },
  {
    id: 'lsdl_sgk_b5',
    subjectId: 'lich_su_dia_li',
    topicId: 'lsdl_sgk_cd2',
    order: 5,
    title: 'Bài 5. Dân cư và hoạt động sản xuất ở vùng Trung du và miền núi phía Bắc',
    summary: 'Nhận biết các dân tộc sinh sống trong vùng và cách khai thác tự nhiên (ruộng bậc thang, thủy điện).',
    estimatedMinutes: 14,
  },
  {
    id: 'lsdl_sgk_b7',
    subjectId: 'lich_su_dia_li',
    topicId: 'lsdl_sgk_cd2',
    order: 6,
    title: 'Bài 7. Đền Hùng và lễ giỗ Tổ Hùng Vương',
    summary: 'Quan sát sơ đồ khu di tích Đền Hùng, truyền thuyết Lạc Long Quân – Âu Cơ và lễ giỗ Tổ 10/3 âm lịch.',
    estimatedMinutes: 10,
  },
  {
    id: 'lsdl_sgk_b8',
    subjectId: 'lich_su_dia_li',
    topicId: 'lsdl_sgk_cd3',
    order: 7,
    title: 'Bài 8. Thiên nhiên vùng Đồng bằng Bắc Bộ',
    summary: 'Tìm hiểu địa hình bằng phẳng, đất phù sa màu mỡ, hệ thống đê và bảo vệ môi trường nước.',
    estimatedMinutes: 8,
  },
  {
    id: 'lsdl_sgk_b9',
    subjectId: 'lich_su_dia_li',
    topicId: 'lsdl_sgk_cd3',
    order: 8,
    title: 'Bài 9. Dân cư và hoạt động sản xuất ở vùng Đồng bằng Bắc Bộ',
    summary: 'Hoạt động trồng lúa nước, nghề thủ công truyền thống và sinh hoạt của cư dân đồng bằng.',
    estimatedMinutes: 8,
  },
  {
    id: 'lsdl_sgk_b10',
    subjectId: 'lich_su_dia_li',
    topicId: 'lsdl_sgk_cd3',
    order: 9,
    title: 'Bài 10. Một số nét văn hóa ở vùng Đồng bằng Bắc Bộ',
    summary: 'Khám phá làng quê truyền thống, lễ hội và đời sống văn hóa vùng Đồng bằng Bắc Bộ.',
    estimatedMinutes: 6,
  },
  {
    id: 'lsdl_sgk_b11',
    subjectId: 'lich_su_dia_li',
    topicId: 'lsdl_sgk_cd3',
    order: 10,
    title: 'Bài 11. Sông Hồng và văn minh sông Hồng',
    summary: 'Các tên gọi của sông Hồng, hoa văn trống đồng Ngọc Lũ và ý thức giữ gìn dòng sông.',
    estimatedMinutes: 10,
  },
  {
    id: 'lsdl_sgk_b12',
    subjectId: 'lich_su_dia_li',
    topicId: 'lsdl_sgk_cd3',
    order: 11,
    title: 'Bài 12. Thăng Long – Hà Nội',
    summary: 'Tìm hiểu lịch sử, vị trí và các hoạt động quảng bá, giữ gìn nét đẹp Thủ đô Hà Nội.',
    estimatedMinutes: 10,
  },
  {
    id: 'lsdl_sgk_b13',
    subjectId: 'lich_su_dia_li',
    topicId: 'lsdl_sgk_cd3',
    order: 12,
    title: 'Bài 13. Văn Miếu – Quốc Tử Giám',
    summary: 'Vai trò của Văn Miếu – Quốc Tử Giám, bia tiến sĩ và truyền thống hiếu học của dân tộc.',
    estimatedMinutes: 8,
  },

  // =========================================================================
  // CÔNG NGHỆ 4
  // =========================================================================
  {
    id: 'cn_sgk_b1',
    subjectId: 'cong_nghe',
    topicId: 'cn_sgk_p1',
    order: 1,
    title: 'Bài 1. Lợi ích của hoa, cây cảnh đối với đời sống',
    summary: 'Trình bày vai trò trang trí, làm quà tặng, tạo không gian xanh và đề xuất bố trí cây cảnh an toàn.',
    estimatedMinutes: 12,
  },
  {
    id: 'cn_sgk_b2',
    subjectId: 'cong_nghe',
    topicId: 'cn_sgk_p1',
    order: 2,
    title: 'Bài 2. Một số loại hoa, cây cảnh phổ biến',
    summary: 'Nhận biết đặc điểm hoa hướng dương, hoa giấy, hoa đào, mai vàng, hoa sen, lan hồ điệp, sen đá, lưỡi hổ, trầu bà.',
    estimatedMinutes: 12,
  },
  {
    id: 'cn_sgk_b3',
    subjectId: 'cong_nghe',
    topicId: 'cn_sgk_p1',
    order: 3,
    title: 'Bài 3. Vật liệu và dụng cụ trồng hoa, cây cảnh trong chậu',
    summary: 'Đặc điểm các loại chậu (nhựa, đất nung, sành, sứ, gỗ), các loại giá thể và cách dùng dụng cụ làm vườn.',
    estimatedMinutes: 15,
  },
  {
    id: 'cn_sgk_b4',
    subjectId: 'cong_nghe',
    topicId: 'cn_sgk_p1',
    order: 4,
    title: 'Bài 4. Gieo hạt hoa, cây cảnh trong chậu',
    summary: 'Thực hành đúng thứ tự các bước chuẩn bị, cho giá thể, gieo hạt, phủ giá thể và tưới giữ ẩm.',
    estimatedMinutes: 12,
  },
  {
    id: 'cn_sgk_b5',
    subjectId: 'cong_nghe',
    topicId: 'cn_sgk_p1',
    order: 5,
    title: 'Bài 5. Trồng hoa, cây cảnh trong chậu',
    summary: 'Quy trình trồng cây hoa con vào chậu: tạo hốc, tháo bầu nhẹ nhàng, đặt cây, lấp giá thể và cố định gốc.',
    estimatedMinutes: 12,
  },
  {
    id: 'cn_sgk_b6',
    subjectId: 'cong_nghe',
    topicId: 'cn_sgk_p1',
    order: 6,
    title: 'Bài 6. Chăm sóc hoa, cây cảnh trong chậu',
    summary: 'Kĩ thuật tưới nước, bón phân, làm cỏ, cắt tỉa lá khô và xử lí tình huống úng nước, sâu hại, gió mạnh.',
    estimatedMinutes: 15,
  },
];

// =========================================================================
// 51 BỘ ĐỀ ÔN TẬP — ĐÁNH SỐ GỌN RÕ, KHÔNG TÓM TẮT ĐỀ, KHÔNG TIÊU ĐỀ TRƯỜNG/THI
// =========================================================================
const TOAN_PDF_EXAMS: ExamMeta[] = [
  {
    id: 'toan_pdf_de00',
    subjectId: 'toan',
    code: 'Đề số 01',
    title: 'Đề ôn tập số 01',
    description: '',
    durationMinutes: 40,
    difficulty: 'co_ban',
  },
  ...Array.from({ length: 14 }, (_, idx) => {
    const idCode = String(idx + 1).padStart(2, '0');
    const displayNum = String(idx + 2).padStart(2, '0');
    return {
      id: `toan_pdf_de${idCode}`,
      subjectId: 'toan' as const,
      code: `Đề số ${displayNum}`,
      title: `Đề ôn tập số ${displayNum}`,
      description: '',
      durationMinutes: 40,
      difficulty: idx + 2 >= 11 ? ('nang_cao' as const) : ('co_ban' as const),
    };
  }),
];

const TIENG_VIET_PDF_EXAMS: ExamMeta[] = ['101', '102', '103', '104', '105', '106'].map(
  (code, idx) => {
    const displayNum = String(idx + 1).padStart(2, '0');
    return {
      id: `tv_pdf_de${code}`,
      subjectId: 'tieng_viet' as const,
      code: `Đề số ${displayNum}`,
      title: `Đề ôn tập số ${displayNum}`,
      description: '',
      durationMinutes: 60,
      difficulty: idx >= 3 ? ('nang_cao' as const) : ('co_ban' as const),
    };
  },
);

const KHOA_HOC_PDF_EXAMS: ExamMeta[] = Array.from({ length: 10 }, (_, idx) => {
  const num = idx + 1;
  const code = String(num).padStart(2, '0');
  return {
    id: `kh_pdf_de${code}`,
    subjectId: 'khoa_hoc' as const,
    code: `Đề số ${code}`,
    title: `Đề ôn tập số ${code}`,
    description: '',
    durationMinutes: 40,
    difficulty: num >= 6 ? ('nang_cao' as const) : ('co_ban' as const),
  };
});

const LICH_SU_PDF_EXAMS: ExamMeta[] = Array.from({ length: 10 }, (_, idx) => {
  const num = idx + 1;
  const code = String(num).padStart(2, '0');
  return {
    id: `lsdl_pdf_de${code}`,
    subjectId: 'lich_su_dia_li' as const,
    code: `Đề số ${code}`,
    title: `Đề ôn tập số ${code}`,
    description: '',
    durationMinutes: 40,
    difficulty: num >= 6 ? ('nang_cao' as const) : ('co_ban' as const),
  };
});

const CONG_NGHE_PDF_EXAMS: ExamMeta[] = Array.from({ length: 10 }, (_, idx) => {
  const num = idx + 1;
  const code = String(num).padStart(2, '0');
  return {
    id: `cn_pdf_de${code}`,
    subjectId: 'cong_nghe' as const,
    code: `Đề số ${code}`,
    title: `Đề ôn tập số ${code}`,
    description: '',
    durationMinutes: 35,
    difficulty: num >= 6 ? ('nang_cao' as const) : ('co_ban' as const),
  };
});

export const IMPORTED_EXAMS: ExamMeta[] = [
  ...TOAN_PDF_EXAMS,
  ...TIENG_VIET_PDF_EXAMS,
  ...KHOA_HOC_PDF_EXAMS,
  ...LICH_SU_PDF_EXAMS,
  ...CONG_NGHE_PDF_EXAMS,
];
