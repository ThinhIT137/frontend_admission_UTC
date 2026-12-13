export function formatSubmissionError(message: unknown, existingDossier = false): string {
    const raw = typeof message === "string" ? message.trim() : "";
    const text = raw.toLowerCase();
    if (
        existingDossier ||
        text.includes("already submitted") ||
        text.includes("trùng nguyện vọng") ||
        text.includes("đã có hồ sơ")
    ) {
        return "Tài khoản CCCD này đã có hồ sơ xét tuyển trên hệ thống cho năm 2026. Mỗi thí sinh chỉ được nộp 1 hồ sơ chính thức. Vui lòng vào trang 'Nguyện vọng của tôi' để theo dõi kết quả, hoặc đăng ký tài khoản với số CCCD khác nếu muốn kiểm thử nộp hồ sơ mới.";
    }

    // SQL statements may list every column, even when a different key conflicts.
    if (
        /\bthi_sinh_so_dien_thoai_key\b/.test(text) ||
        /số điện thoại(?: này)? đã (?:được )?(?:sử dụng|đăng ký|tồn tại)/.test(text) ||
        /\bphone(?: number)? (?:is |has been )?already (?:in use|used|registered|exists)\b/.test(text)
    ) {
        return "Số điện thoại này đã được sử dụng bởi một tài khoản thí sinh khác trên hệ thống. Vui lòng quay lại Bước 2 để kiểm tra và nhập số điện thoại chưa từng đăng ký.";
    }
    if (/duplicate key|unique constraint|uniqueviolation|\b23505\b|\bp2002\b/.test(text)) {
        return "Không thể nộp hồ sơ do trùng dữ liệu. Vui lòng kiểm tra thông tin đã đăng ký hoặc liên hệ bộ phận tuyển sinh để được hỗ trợ.";
    }
    return raw || "Chưa xác nhận được lần nộp. Vui lòng thử lại để đối soát.";
}
