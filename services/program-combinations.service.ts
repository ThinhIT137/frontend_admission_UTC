import prisma from "@/libs/prisma";
import { adminService } from "./user.service";

/**
 * - Xác thực quản trị viên, kiểm tra mã chương trình, năm và danh sách tổ hợp không trùng.
 * - Khóa chuong_trinh_dao_tao theo ma_chuong_trinh và đối chiếu các mã với to_hop_xet_tuyen.ma_to_hop.
 * - Tìm ctdt_to_hop sắp bị gỡ theo ma_chuong_trinh và nam, chặn nếu nguyen_vong_sinh_vien còn dùng tổ hợp trong năm đó.
 * - Xóa liên kết thừa và thêm liên kết thiếu trong cùng giao dịch.
 */
export async function replaceProgramCombinations(program: string, year: number, combinations: string[]) {
  await adminService.getAdminId();
  if (typeof program !== "string" || !program.trim() || !Number.isInteger(year) || year < 2000 || year > 2100 ||
      !Array.isArray(combinations) || combinations.length > 1000 ||
      combinations.some(code => typeof code !== "string" || !code.trim()) || new Set(combinations).size !== combinations.length)
    throw new Error("Danh sách tổ hợp hoặc năm tuyển sinh không hợp lệ");
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT ma_chuong_trinh FROM chuong_trinh_dao_tao WHERE ma_chuong_trinh = ${program} FOR UPDATE`;
    if (!await tx.chuongTrinhDaoTao.findUnique({ where: { ma_chuong_trinh: program } })) throw new Error("Chương trình không tồn tại");
    const subjects = await tx.toHopXetTuyen.count({ where: { ma_to_hop: { in: combinations } } });
    if (subjects !== combinations.length) throw new Error("Tổ hợp không tồn tại");
    // Chỉ kiểm tra nguyện vọng của các tổ hợp sắp bị gỡ trong năm đang chỉnh sửa.
    const removed = await tx.ctdtToHop.findMany({ where: { ma_chuong_trinh: program, nam: year, ma_to_hop: { notIn: combinations } } });
    if (removed.length && await tx.nguyenVongSinhVien.count({ where: { ma_chuong_trinh: program, nam_tuyen_sinh: year,
      ma_to_hop: { in: removed.map(row => row.ma_to_hop) } } }))
      throw new Error("Không thể bỏ tổ hợp đang có hồ sơ xét tuyển");
    await tx.ctdtToHop.deleteMany({ where: { ma_chuong_trinh: program, nam: year, ma_to_hop: { notIn: combinations } } });
    await tx.ctdtToHop.createMany({ data: combinations.map(ma_to_hop => ({ ma_chuong_trinh: program, nam: year, ma_to_hop })), skipDuplicates: true });
  });
}
