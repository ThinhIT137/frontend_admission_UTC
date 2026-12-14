import prisma, { prismaPublic } from "@/libs/prisma";
import { adminService } from "./user.service";

/**
 * - Xác thực quản trị viên, kiểm tra mã và ba môn rồi lập các hoán vị.
 * - Khóa giao dịch và tìm bộ môn trùng trong to_hop_xet_tuyen, bỏ qua ma_to_hop hiện tại khi sửa.
 * - Tạo mới hoặc cập nhật theo ma_to_hop rồi trả tổ hợp đã lưu.
 */
async function saveCombination(code: string, raw: string[], editing: boolean) {
    await adminService.getAdminId();
    validateCombination(code, raw);
    const subjects = raw.map(s => s.trim());
    const permutations = subjects.flatMap((a, i) => subjects.flatMap((b, j) => i === j ? [] :
        [{ ma_mon_1: a, ma_mon_2: b, ma_mon_3: subjects.find((_, k) => k !== i && k !== j)! }]));
    return prisma.$transaction(async tx => {
        // Khóa chung ngăn hai giao dịch đồng thời lưu cùng bộ môn theo thứ tự khác nhau.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(71026301)`;
        const duplicate = await tx.toHopXetTuyen.findFirst({ where: {
            ...(editing ? { ma_to_hop: { not: code.trim() } } : {}), OR: permutations,
        } });
        if (duplicate) throw new Error("Bộ ba môn này đã có trong một tổ hợp khác");
        const data = { ma_mon_1: subjects[0], ma_mon_2: subjects[1], ma_mon_3: subjects[2] };
        return editing ? tx.toHopXetTuyen.update({ where: { ma_to_hop: code.trim() }, data })
            : tx.toHopXetTuyen.create({ data: { ma_to_hop: code.trim(), ...data } });
    });
}

/**
 * - Kiểm tra mã tổ hợp và mã từng môn sau khi bỏ khoảng trắng.
 * - Báo lỗi nếu không có đúng ba mã môn khác nhau.
 */
const validateCombination = (code: string, subjects: string[]) => {
    if (typeof code !== "string" || !code.trim()) throw new Error("Thiếu mã tổ hợp");
    if (subjects.some(subject => typeof subject !== "string" || !subject.trim())) {
        throw new Error("Vui lòng chọn đủ ba môn");
    }
    if (new Set(subjects.map(subject => subject.trim())).size !== 3) {
        throw new Error("Ba môn trong tổ hợp phải khác nhau");
    }
};

export const toHopXetTuyenService = {
    /**
     * - Đọc to_hop_xet_tuyen kèm ba môn và số liên kết ctdt_to_hop.
     * - Trả các tổ hợp theo ma_to_hop tăng dần.
     */
    getAll: async () => {
        return await prismaPublic.toHopXetTuyen.findMany({
            include: {
                mon_1: true,
                mon_2: true,
                mon_3: true,
                _count: {
                    select: { ctdt_to_hop: true }
                }
            },
            orderBy: {
                ma_to_hop: "asc",
            },
        });
    },

    /**
     * - Gom ba mã môn rồi gọi saveCombination ở chế độ tạo.
     * - Trả bản ghi mới trong to_hop_xet_tuyen sau khi kiểm tra trùng.
     */
    create: async (ma_to_hop: string, ma_mon_1: string, ma_mon_2: string, ma_mon_3: string) => {
        return saveCombination(ma_to_hop, [ma_mon_1, ma_mon_2, ma_mon_3], false);
    },

    /**
     * - Gọi saveCombination ở chế độ sửa với ma_to_hop và ba mã môn.
     * - Trả tổ hợp đã cập nhật trong to_hop_xet_tuyen.
     */
    update: async (ma_to_hop: string, ma_mon_1: string, ma_mon_2: string, ma_mon_3: string) => {
        return saveCombination(ma_to_hop, [ma_mon_1, ma_mon_2, ma_mon_3], true);
    },

    /**
     * - Xác thực quản trị viên bằng getAdminId.
     * - Xóa to_hop_xet_tuyen theo ma_to_hop và trả bản ghi đã xóa.
     */
    delete: async (ma_to_hop: string) => {
        await adminService.getAdminId();
        return await prisma.toHopXetTuyen.delete({
            where: { ma_to_hop }
        });
    },

    /**
     * - Lọc ctdt_to_hop theo ma_to_hop và lấy chuong_trinh_dao_tao liên quan.
     * - Trả danh sách theo nam giảm dần.
     */
    getProgramsByToHop: async (ma_to_hop: string) => {
        return await prismaPublic.ctdtToHop.findMany({
            where: { ma_to_hop },
            include: {
                chuong_trinh: true
            },
            orderBy: {
                nam: "desc"
            }
        });
    },

    /**
     * - Xác thực quản trị viên rồi ghép mỗi ma_chuong_trinh với ma_to_hop và nam.
     * - Thêm hàng loạt vào ctdt_to_hop, bỏ qua dòng trùng và trả số dòng đã thêm.
     */
    addProgramToToHop: async (ma_to_hop: string, ma_chuong_trinhs: string[], nam: number) => {
        await adminService.getAdminId();
        return await prisma.ctdtToHop.createMany({
            data: ma_chuong_trinhs.map(ma => ({
                ma_to_hop,
                ma_chuong_trinh: ma,
                nam
            })),
            skipDuplicates: true // In case they are already added
        });
    },

    /**
     * - Xác thực quản trị viên bằng getAdminId.
     * - Xóa ctdt_to_hop theo ma_ctdt_to_hop và trả liên kết đã xóa.
     */
    removeProgramFromToHop: async (ma_ctdt_to_hop: string) => {
        await adminService.getAdminId();
        return await prisma.ctdtToHop.delete({
            where: { ma_ctdt_to_hop }
        });
    }
};
