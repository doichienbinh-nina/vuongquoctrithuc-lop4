import { SubjectMeta, SubjectId } from '../types/curriculum';

export const WORLD_MAP_BACKDROP_URL =
  '/src/assets/images/world_map_backdrop_1796552388194.jpg';

export const SUBJECTS: SubjectMeta[] = [
  {
    id: 'toan',
    name: 'Toán học',
    islandName: 'Đảo Đài Quan Sát Số Học',
    tagline: 'Số có nhiều chữ số · Góc · Phép tính · Giải toán',
    description:
      'Luyện đặt tính rồi tính, đổi đơn vị đo, nhận biết góc, tính thuận tiện và giải bài toán có lời văn.',
    imageUrl: '/src/assets/images/island_toan_hoc_1796552389153.jpg',
    accentHex: '#0284c7',
    accentBgClass: 'bg-sky-600',
    accentTextClass: 'text-sky-800',
    accentBorderClass: 'border-sky-300',
    accentSoftBgClass: 'bg-sky-50',
    shadowHex: '#0369a1',
  },
  {
    id: 'tieng_viet',
    name: 'Tiếng Việt',
    islandName: 'Đảo Đình Văn Chương',
    tagline: 'Đọc hiểu · Luyện từ và câu · Tập làm văn',
    description:
      'Luyện đọc hiểu truyện kể, phân biệt từ loại, dấu câu, biện pháp nhân hóa và viết bài văn sinh động.',
    imageUrl: '/src/assets/images/island_tieng_viet_1796552389524.jpg',
    accentHex: '#d97706',
    accentBgClass: 'bg-amber-600',
    accentTextClass: 'text-amber-800',
    accentBorderClass: 'border-amber-300',
    accentSoftBgClass: 'bg-amber-50',
    shadowHex: '#b45309',
  },
  {
    id: 'khoa_hoc',
    name: 'Khoa học',
    islandName: 'Đảo Nhà Kính Khám Phá',
    tagline: 'Chất · Năng lượng · Thực vật và động vật',
    description:
      'Khám phá nước, không khí, ánh sáng, âm thanh, nhiệt độ và nhu cầu sống của thực vật, động vật.',
    imageUrl: '/src/assets/images/island_khoa_hoc_1796552389846.jpg',
    accentHex: '#059669',
    accentBgClass: 'bg-emerald-600',
    accentTextClass: 'text-emerald-800',
    accentBorderClass: 'border-emerald-300',
    accentSoftBgClass: 'bg-emerald-50',
    shadowHex: '#047857',
  },
  {
    id: 'lich_su_dia_li',
    name: 'Lịch sử & Địa lí',
    islandName: 'Đảo Cổ Thành Non Sông',
    tagline: 'Địa phương em · Trung du miền núi · Đồng bằng Bắc Bộ',
    description:
      'Tìm hiểu phương tiện học tập, bản đồ Việt Nam, Đền Hùng, văn minh sông Hồng và Thăng Long – Hà Nội.',
    imageUrl: '/src/assets/images/island_lich_su_dia_li_1796552390979.jpg',
    accentHex: '#c2410c',
    accentBgClass: 'bg-orange-600',
    accentTextClass: 'text-orange-800',
    accentBorderClass: 'border-orange-300',
    accentSoftBgClass: 'bg-orange-50',
    shadowHex: '#9a3412',
  },
  {
    id: 'cong_nghe',
    name: 'Công nghệ',
    islandName: 'Đảo Xưởng Sáng Tạo Công Nghệ',
    tagline: 'Hoa, cây cảnh · Vật liệu · Gieo hạt · Chăm sóc',
    description:
      'Tìm hiểu lợi ích và các loài hoa, cây cảnh phổ biến cùng quy trình gieo hạt, trồng và chăm sóc cây trong chậu.',
    imageUrl: '/src/assets/images/island_cong_nghe_1796553448598.jpg',
    accentHex: '#0d9488',
    accentBgClass: 'bg-teal-600',
    accentTextClass: 'text-teal-800',
    accentBorderClass: 'border-teal-300',
    accentSoftBgClass: 'bg-teal-50',
    shadowHex: '#0f766e',
  },
];

export const SUBJECT_MAP: Partial<Record<SubjectId, SubjectMeta>> = SUBJECTS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Partial<Record<SubjectId, SubjectMeta>>,
);

export function getSubjectMeta(subjectId: SubjectId): SubjectMeta {
  return SUBJECT_MAP[subjectId] ?? SUBJECTS[0];
}
