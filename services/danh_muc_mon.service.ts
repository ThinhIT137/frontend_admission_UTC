import prisma, { prismaPublic } from "@/libs/prisma";

export const danhMucMonService = {
    /**
     * - Đọc toàn bộ danh_muc_mon_hoc qua kết nối công khai.
     * - Trả danh sách theo ma_mon tăng dần.
     */
    getAll: async () => {
        return await prismaPublic.danhMucMonHoc.findMany({
            orderBy: {
                ma_mon: "asc",
            },
        });
    },

    /**
     * - Kiểm tra quyền quản trị bằng getAdminId.
     * - Thêm ma_mon và ten_mon vào danh_muc_mon_hoc rồi trả môn mới.
     */
    create: async (ma_mon: string, ten_mon: string) => {
        await adminService.getAdminId();
        return await prisma.danhMucMonHoc.create({
            data: {
                ma_mon,
                ten_mon
            }
        });
    },

    /**
     * - Kiểm tra quyền quản trị bằng getAdminId.
     * - Đổi ten_mon trong danh_muc_mon_hoc theo ma_mon và trả bản ghi đã sửa.
     */
    update: async (ma_mon: string, ten_mon: string) => {
        await adminService.getAdminId();
        return await prisma.danhMucMonHoc.update({
            where: { ma_mon },
            data: {
                ten_mon
            }
        });
    },

    /**
     * - Kiểm tra quyền quản trị bằng getAdminId.
     * - Xóa danh_muc_mon_hoc theo ma_mon và trả bản ghi đã xóa.
     */
    delete: async (ma_mon: string) => {
        await adminService.getAdminId();
        return await prisma.danhMucMonHoc.delete({
            where: { ma_mon }
        });
    }
};
import { adminService } from "./user.service";
