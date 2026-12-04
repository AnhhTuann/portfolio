# Triển khai Portfolio trên Vercel và Neon

- Vercel `portfolio` phục vụ bản build tĩnh Vite từ `frontend`, với `npm ci`, `npm run build` và thư mục đầu ra `dist`. `frontend/vercel.json` chuyển `/api/*` đến `portfolio-api-free.vercel.app` và hỗ trợ mở trực tiếp các trang React Router.
- Vercel `portfolio-api-free` chạy Express từ `backend` bằng preset Node. Cấu hình riêng `DATABASE_URL` (Neon, TLS xác thực chứng chỉ) và `JWT_SECRET` (chuỗi ngẫu nhiên mạnh, ổn định giữa các bản phát hành). Giữ giá trị hiện có khi chuyển phiên bản để duy trì dữ liệu và phiên đăng nhập.
- Tên miền đang dùng là `anhhtuann.duckdns.org`. Sau khi Git tự kích hoạt build, kiểm tra SHA của bản production, HTTPS, tải trực tiếp `/admin`, và `GET /api/health` đi qua tên miền frontend.
- `VITE_API_URL` chỉ dùng khi chạy Vite dev. Với hai origin khác nhau khi phát triển, thêm origin của frontend vào `CORS_ALLOWED_ORIGINS` ở backend. Docker/Nginx tiếp tục dùng proxy cùng origin.
- Vercel đọc schema hiện có. Chỉ khởi tạo schema hoặc tài khoản đầu tiên từ môi trường quản trị có quyền truy cập trực tiếp; xem `backend/setup-admin.js`. Kiểm tra đăng nhập và thao tác ghi trên PostgreSQL cô lập trước khi phát hành.
- Express giới hạn JSON ở 3 MB trên Vercel. Vercel còn giới hạn cả request lẫn response; theo dõi kích thước danh sách dự án/tranh vì chúng chứa ảnh Base64. Nội dung ảnh hiện có tiếp tục nằm trên Neon.
- Render `portfolio` là backend Express độc lập có thể chạy cùng mã nguồn. Xác nhận người dùng, dữ liệu và tích hợp còn phụ thuộc service này trước khi cân nhắc dừng. Render Free có thời gian khởi động lại sau khi idle và hạn mức dùng chung theo workspace.
