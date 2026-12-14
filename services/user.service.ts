import { Prisma, PrismaClient } from "@/app/generated/prisma/client";
import { VaiTroAdmin } from "@/constants/role";
import {
    CreateAdminRequest,
    UpdateAdminRequest,
} from "@/libs/admin_account/adminAccountProps";
import { LoginPayload } from "@/libs/auth";
import { readAuthWithReconnect } from "@/libs/auth-read";
import prisma from "@/libs/prisma";
import { ACCESS_TOKEN_MAX_AGE, REFRESH_TOKEN_MAX_AGE } from "@/libs/token";
import { hashPassword, verifyPassword } from "@/libs/utils/password";
import { cookieService } from "./cookie.service";
import { tokenService } from "./token.service";

/** Quản lý tài khoản admin bằng Prisma và JWT của Next.js; tách biệt tài khoản thí sinh ở backend điểm. */
export const adminService = {
    /* =====================================================================
     Kiểm tra admin
     - Tra bảng admin theo ma_admin bằng kết nối hiện tại.
     - Chỉ thử kết nối lại khi dùng Prisma Client mặc định.
     - Trả true nếu tìm thấy tài khoản.
    =====================================================================*/
    isValidAdmin: async (
        ma_admin: string,
        client: Prisma.TransactionClient | PrismaClient = prisma,
    ) => {
        /**
         * - Tìm bản ghi admin theo ma_admin.
         * - Trả bản ghi hoặc null cho bước kiểm tra.
         */
        const read = () => client.admin.findUnique({ where: { ma_admin } });
        // Không thử lại trong transaction đã bị lỗi; outage phải truyền lên,
        // không được coi như tài khoản bị vô hiệu rồi xóa phiên đang hợp lệ.
        const admin = await (client === prisma
            ? readAuthWithReconnect(read)
            : read());
        return admin !== null;
    },
    /* =====================================================================
     Đăng nhập
     - Tìm admin theo email và đối chiếu mật khẩu với mat_khau đã băm.
     - Từ chối khi sai thông tin, nếu đúng thì tạo cặp token theo ma_admin.
     - Ghi accessToken và refreshToken vào cookie.
    =====================================================================*/
    login: async ({ email, password }: LoginPayload) => {
        const user = await readAuthWithReconnect(() =>
            prisma.admin.findUnique({
                where: { email: email },
            }),
        );

        if (!user || !(await verifyPassword(password, user.mat_khau)))
            throw new Error("Email hoặc mật khẩu không chính xác!");

        // Chỉ phát token sau khi kiểm tra mật khẩu băm; không lưu mật khẩu vào token.
        const [accessToken, refreshToken] = await tokenService.generateToken(
            user.ma_admin,
        );

        await cookieService.setToken(
            ["accessToken", accessToken, ACCESS_TOKEN_MAX_AGE],
            ["refreshToken", refreshToken, REFRESH_TOKEN_MAX_AGE],
        );
    },

    /* =====================================================================
     Đăng xuất
     - Xóa cookie accessToken.
     - Xóa cookie refreshToken.
    =====================================================================*/
    logOut: async () => {
        await cookieService.deleteCookie("accessToken");
        await cookieService.deleteCookie("refreshToken");
    },
    /* =====================================================================
     Refresh Access Token
     - Đọc và xác minh refreshToken, báo lỗi nếu thiếu.
     - Kiểm tra admin WHERE ma_admin = payload.userId, xóa phiên nếu token sai hoặc tài khoản không còn.
     - Cấp cặp token mới rồi thay hai cookie cũ.
    =====================================================================*/
    refreshAccessToken: async () => {
        const refresh = await cookieService.getCookie("refreshToken");

        if (!refresh) {
            throw new Error("Refresh token không tồn tại");
        }

        const payload = await tokenService.verifyRefreshToken(refresh);

        if (!payload) {
            await cookieService.deleteCookie("refreshToken");
            await cookieService.deleteCookie("accessToken");
            throw new Error("Refresh token không hợp lệ");
        }

        // Chữ ký hợp lệ chưa đủ: tài khoản admin vẫn phải còn tồn tại trong database.
        const isStillValid = await adminService.isValidAdmin(payload.userId);
        if (!isStillValid) {
            await cookieService.deleteCookie("refreshToken");
            await cookieService.deleteCookie("accessToken");
            throw new Error("Tài khoản đã bị vô hiệu hóa");
        }

        const [accessToken, refreshToken] = await tokenService.generateToken(
            payload.userId,
        );

        await cookieService.deleteCookie("accessToken");
        await cookieService.deleteCookie("refreshToken");

        await cookieService.setToken(
            ["accessToken", accessToken, ACCESS_TOKEN_MAX_AGE],
            ["refreshToken", refreshToken, REFRESH_TOKEN_MAX_AGE],
        );
    },
    /* =====================================================================
     getUser
     - Đọc và xác minh accessToken, trả null nếu thiếu hoặc sai.
     - Tra admin WHERE ma_admin = payload.userId kèm vai_tro.
     - Trả thông tin hiển thị không chứa mật khẩu hoặc null nếu không tìm thấy.
    =====================================================================*/
    getCurrentUser: async () => {
        const token = await cookieService.getCookie("accessToken");
        if (!token) {
            return null;
        }
        const payload = await tokenService.verifyAccessToken(token);
        if (!payload) {
            await cookieService.deleteCookie("accessToken");
            return null;
        }
        const user = await readAuthWithReconnect(() =>
            prisma.admin.findUnique({
                where: {
                    ma_admin: payload.userId,
                },
                select: {
                    ma_admin: true,
                    ho_ten: true,
                    email: true,
                    vai_tro: true,
                    create_at: true,
                },
            }),
        );

        return user;
    },
    /*
        get admin_id
        - Xác minh accessToken và thử gia hạn nếu cần khi có refreshToken.
        - Kiểm tra userId rồi tìm admin WHERE ma_admin = userId kèm vai_tro.
        - Chỉ trả mã tài khoản có vai trò super_admin hoặc chuyen_vien.
    */
    getAdminId: async () => {
        let accesstoken = await cookieService.getCookie("accessToken");
        let payload = accesstoken
            ? await tokenService.verifyAccessToken(accesstoken)
            : null;
        if (!payload && (await cookieService.getCookie("refreshToken"))) {
            await adminService.refreshAccessToken();
            accesstoken = await cookieService.getCookie("accessToken");
            payload = accesstoken
                ? await tokenService.verifyAccessToken(accesstoken)
                : null;
        }
        if (!accesstoken) {
            throw new Error("Bạn không có quyền truy cập");
        }
        if (!payload) {
            throw new Error("Token không hợp lệ");
        }
        if (typeof payload.userId !== "string" || !payload.userId)
            throw new Error("Token không có danh tính quản trị");
        const userId = payload.userId;
        const actor = await readAuthWithReconnect(() =>
            prisma.admin.findUnique({
                where: { ma_admin: userId },
                include: { vai_tro: true },
            }),
        );
        if (
            !actor ||
            !["super_admin", "chuyen_vien"].includes(actor.vai_tro.ten_vai_tro)
        )
            throw new Error("Tài khoản không có quyền quản trị");
        return payload.userId;
    },

    /*====================================================================
        Check Super Admin
        - Tìm admin theo ma_admin kèm bản ghi vai_tro.
        - Trả true khi ten_vai_tro bằng super_admin.
    ====================================================================*/
    isSuperAdmin: async (ma_admin: string) => {
        const admin = await readAuthWithReconnect(() =>
            prisma.admin.findUnique({
                where: { ma_admin },
                include: { vai_tro: true },
            }),
        );
        return admin?.vai_tro?.ten_vai_tro === VaiTroAdmin.super_admin;
    },

    /*====================================================================
        Get Danh sách Admin
        - Lọc admin theo ho_ten hoặc email và vai_tro.ten_vai_tro nếu có.
        - Đếm và lấy một trang theo create_at giảm dần.
        - Trả thông tin tài khoản, tổng số dòng, trang và tổng số trang.
    ====================================================================*/
    get: async (
        search?: string,
        role?: VaiTroAdmin,
        page: number = 1,
        limit: number = 10,
    ) => {
        const where: Prisma.AdminWhereInput = {};

        if (search) {
            where.OR = [
                { ho_ten: { contains: search, mode: "insensitive" } },
                { email: { contains: search, mode: "insensitive" } },
            ];
        }

        if (role) {
            where.vai_tro = { ten_vai_tro: role };
        }

        const total = await prisma.admin.count({ where });
        const skip = (page - 1) * limit;

        const data = await prisma.admin.findMany({
            where,
            select: {
                ma_admin: true,
                ho_ten: true,
                email: true,
                vai_tro: true,
                create_at: true,
            },
            orderBy: { create_at: "desc" },
            skip,
            take: limit,
        });

        return {
            data,
            total,
            page,
            totalPages: Math.ceil(total / limit),
        };
    },

    /*====================================================================
        Create Admin
        - Dùng isSuperAdmin để kiểm tra ma_admin_thuc_hien.
        - Tra admin theo email và từ chối nếu đã tồn tại.
        - Băm mật khẩu rồi thêm tài khoản vào admin.
    ====================================================================*/
    create: async (data: CreateAdminRequest, ma_admin_thuc_hien: string) => {
        if (!(await adminService.isSuperAdmin(ma_admin_thuc_hien))) {
            throw new Error("Chỉ Super Admin mới có quyền tạo tài khoản");
        }

        const existing = await prisma.admin.findUnique({
            where: { email: data.email },
        });
        if (existing) throw new Error("Email đã tồn tại trong hệ thống");

        const hashed = await hashPassword(data.mat_khau);

        await prisma.admin.create({
            data: {
                ...data,
                mat_khau: hashed as string,
            },
        });
    },

    /*====================================================================
        Update Admin
        - Yêu cầu quyền Super Admin khi sửa người khác hoặc thay ma_vai_tro.
        - Băm mật khẩu mới nếu có, nếu không thì giữ mật khẩu cũ.
        - Kiểm tra email mới trong admin và từ chối khi tài khoản khác đang dùng.
        - Cập nhật admin theo ma_admin.
    ====================================================================*/
    update: async (
        ma_admin: string,
        data: UpdateAdminRequest,
        ma_admin_thuc_hien: string,
    ) => {
        const isSelf = ma_admin === ma_admin_thuc_hien;
        if (!isSelf || data.ma_vai_tro !== undefined) {
            if (!(await adminService.isSuperAdmin(ma_admin_thuc_hien))) {
                throw new Error(
                    isSelf
                        ? "Chỉ Super Admin mới có quyền thay đổi vai trò"
                        : "Chỉ Super Admin mới có quyền cập nhật tài khoản người khác",
                );
            }
        }

        const updateData: any = { ...data };
        if (data.mat_khau) {
            updateData.mat_khau = (await hashPassword(data.mat_khau)) as string;
        } else {
            delete updateData.mat_khau; // Không update mật khẩu nếu không truyền
        }

        if (data.email) {
            const existing = await prisma.admin.findUnique({
                where: { email: data.email },
            });
            if (existing && existing.ma_admin !== ma_admin) {
                throw new Error("Email đã tồn tại trong hệ thống");
            }
        }

        await prisma.admin.update({
            where: { ma_admin },
            data: updateData,
        });
    },

    /*====================================================================
        Delete Admin
        - Gọi isSuperAdmin(ma_admin_thuc_hien) và từ chối nếu người thực hiện không phải Super Admin.
        - Chặn tự xóa khi ma_admin = ma_admin_thuc_hien.
        - Xóa tài khoản đích bằng DELETE FROM admin WHERE ma_admin = :ma_admin.
    ====================================================================*/
    delete: async (ma_admin: string, ma_admin_thuc_hien: string) => {
        if (!(await adminService.isSuperAdmin(ma_admin_thuc_hien))) {
            throw new Error("Chỉ Super Admin mới có quyền xóa tài khoản");
        }
        if (ma_admin === ma_admin_thuc_hien) {
            throw new Error("Không thể tự xóa chính mình");
        }

        await prisma.admin.delete({
            where: { ma_admin },
        });
    },
};
