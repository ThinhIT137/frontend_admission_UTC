import { cookies } from "next/headers";

export const cookieService = {
    /**
     * - Lấy kho cookie của yêu cầu hiện tại.
     * - Ghi token theo tên với HttpOnly, SameSite=Lax và thời hạn tính bằng giây.
     */
    setAuthToken: async (
        token_name: string,
        token: string,
        maxAgeInSeconds: number,
    ) => {
        const cookieStore = await cookies();

        cookieStore.set(token_name, token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            path: "/",
            maxAge: maxAgeInSeconds,
        });
    },

    /**
     * - Lấy kho cookie rồi ghi token truy cập với thời hạn riêng.
     * - Ghi token làm mới với cùng phạm vi đường dẫn và chính sách bảo mật.
     */
    setToken: async (
        [accessTokenName, accessTokenValue, accessTokenMaxAge]: [
            string,
            string,
            number,
        ],
        [refreshTokenName, refreshTokenValue, refreshTokenMaxAge]: [
            string,
            string,
            number,
        ],
    ) => {
        const cookieStore = await cookies();

        cookieStore.set(accessTokenName, accessTokenValue, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            path: "/",
            maxAge: accessTokenMaxAge,
        });

        cookieStore.set(refreshTokenName, refreshTokenValue, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            path: "/",
            maxAge: refreshTokenMaxAge,
        });
    },

    /**
     * - Tìm cookie theo name trong yêu cầu hiện tại.
     * - Trả giá trị hoặc undefined nếu cookie chưa có.
     */
    getCookie: async (name: string) => {
        const cookieStore = await cookies();
        return cookieStore.get(name)?.value;
    },

    /**
     * - Lấy kho cookie của yêu cầu hiện tại.
     * - Xóa cookie theo name.
     */
    deleteCookie: async (name: string) => {
        const cookieStore = await cookies();
        cookieStore.delete(name);
    },
};
