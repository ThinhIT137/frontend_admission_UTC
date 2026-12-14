import { ACCESS_SECRET, REFRESH_SECRET, TokenPayload } from "@/libs/token";
import { jwtVerify, SignJWT } from "jose";

export const tokenService = {
    /**
     * - Đặt userId làm chủ thể JWT và thời hạn 15 phút.
     * - Ký HS256 bằng ACCESS_SECRET rồi trả token truy cập.
     */
    generateAccessToken: async (userId: string): Promise<string> => {
        try {
            return await new SignJWT({ userId })
                .setProtectedHeader({ alg: "HS256" })
                .setSubject(userId)
                .setIssuedAt()
                .setExpirationTime("15m")
                .sign(ACCESS_SECRET);
        } catch (err) {
            throw new Error(`Lỗi khởi tạo access token: ${String(err)}`);
        }
    },

    /**
     * - Đặt userId làm chủ thể JWT và thời hạn 7 ngày.
     * - Ký HS256 bằng REFRESH_SECRET rồi trả token làm mới.
     */
    generateRefreshToken: async (userId: string): Promise<string> => {
        try {
            return await new SignJWT({ userId })
                .setProtectedHeader({ alg: "HS256" })
                .setSubject(userId)
                .setIssuedAt()
                .setExpirationTime("7d")
                .sign(REFRESH_SECRET);
        } catch (err) {
            throw new Error(`Lỗi khởi tạo refresh token: ${String(err)}`);
        }
    },

    /**
     * - Tạo token truy cập rồi tạo token làm mới cho cùng userId.
     * - Trả cặp token theo thứ tự vừa tạo.
     */
    generateToken: async (userId: string): Promise<[string, string]> => {
        return [
            await tokenService.generateAccessToken(userId),
            await tokenService.generateRefreshToken(userId),
        ];
    },

    /**
     * - Xác minh JWT bằng ACCESS_SECRET.
     * - Trả null nếu xác minh lỗi, thiếu userId hợp lệ hoặc có vai trò thi_sinh.
     * - Trả dữ liệu JWT đã xác minh.
     */
    verifyAccessToken: async (token: string): Promise<TokenPayload | null> => {
        try {
            // Token thí sinh dù hợp lệ cũng không được dùng làm phiên quản trị.
            const { payload } = await jwtVerify(token, ACCESS_SECRET);
            if (typeof payload.userId !== "string" || !payload.userId || payload.role === "thi_sinh") return null;
            return {
                userId: payload.userId as string,
                ...payload,
            };
        } catch (err) {
            return null;
        }
    },

    /**
     * - Xác minh JWT bằng REFRESH_SECRET.
     * - Loại token có userId không hợp lệ hoặc có vai trò thi_sinh.
     * - Trả dữ liệu JWT hợp lệ hoặc null khi kiểm tra thất bại.
     */
    verifyRefreshToken: async (token: string): Promise<TokenPayload | null> => {
        try {
            const { payload } = await jwtVerify(token, REFRESH_SECRET);
            if (typeof payload.userId !== "string" || !payload.userId || payload.role === "thi_sinh") return null;
            return {
                userId: payload.userId as string,
                ...payload,
            };
        } catch (err) {
            return null;
        }
    },
};
