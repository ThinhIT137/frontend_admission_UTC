import { adminService } from "./user.service";
import prisma, { prismaPublic } from "@/libs/prisma";

export const khoiNganhService = {
    /**
     * - Đọc khoi_nganh và đếm số nganh_hoc thuộc từng khối.
     * - Trả các khối theo ma_khoi_nganh tăng dần.
     */
    getAll: async () => {
        return await prismaPublic.khoiNganh.findMany({
            include: {
                _count: {
                    select: { nganh_hoc: true },
                },
            },
            orderBy: {
                ma_khoi_nganh: "asc",
            },
        });
    },

    /**
     * - Kiểm tra admin theo ma_admin trong giao dịch.
     * - Thêm mã và tên vào khoi_nganh rồi trả khối mới.
     */
    create: async (ma_khoi_nganh: string, ten_khoi_nganh: string, ma_admin: string) => {
        return await prisma.$transaction(async (tx) => {
            if (!(await adminService.isValidAdmin(ma_admin, tx))) {
                throw new Error("Admin không tồn tại");
            }
            return await tx.khoiNganh.create({
                data: {
                    ma_khoi_nganh,
                    ten_khoi_nganh,
                },
            });
        });
    },

    /**
     * - Kiểm tra admin theo ma_admin trong giao dịch.
     * - Tìm khoi_nganh WHERE ma_khoi_nganh = ma_khoi_nganh_cu.
     * - Lưu mã mới và tên khối rồi trả bản ghi đã sửa.
     */
    update: async (ma_khoi_nganh_cu: string, ma_khoi_nganh_moi: string, ten_khoi_nganh: string, ma_admin: string) => {
        return await prisma.$transaction(async (tx) => {
            if (!(await adminService.isValidAdmin(ma_admin, tx))) {
                throw new Error("Admin không tồn tại");
            }
            return await tx.khoiNganh.update({
                where: { ma_khoi_nganh: ma_khoi_nganh_cu },
                data: {
                    ma_khoi_nganh: ma_khoi_nganh_moi,
                    ten_khoi_nganh,
                },
            });
        });
    },

    /**
     * - Kiểm tra admin theo ma_admin trong giao dịch.
     * - Xóa khoi_nganh theo ma_khoi_nganh và trả bản ghi đã xóa.
     */
    delete: async (ma_khoi_nganh: string, ma_admin: string) => {
        return await prisma.$transaction(async (tx) => {
            if (!(await adminService.isValidAdmin(ma_admin, tx))) {
                throw new Error("Admin không tồn tại");
            }
            return await tx.khoiNganh.delete({
                where: { ma_khoi_nganh },
            });
        });
    },
};
