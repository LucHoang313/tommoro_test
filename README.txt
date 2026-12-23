CELL DISPATCH – HƯỚNG DẪN CÀI ĐẶT

Dự án gồm:
- index.html: cấu trúc giao diện
- style.css: giao diện responsive
- app.js: xử lý vai trò, gửi/nhận realtime, âm thanh
- firestore.rules: quy tắc bảo vệ dữ liệu Firestore

A. TẠO FIREBASE
1. Truy cập https://console.firebase.google.com/ và tạo project.
2. Trong Project settings > General > Your apps, tạo ứng dụng Web (biểu tượng </>).
3. Sao chép firebaseConfig và thay các giá trị YOUR_... trong app.js.
4. Vào Authentication > Sign-in method, bật Anonymous.
5. Vào Firestore Database > Create database.
6. Chọn tab Rules, dán nội dung file firestore.rules và bấm Publish.

B. CHẠY THỬ TRÊN MÁY
Không mở index.html trực tiếp bằng file://. Hãy chạy qua máy chủ web tĩnh.
Ví dụ dùng VS Code: cài extension Live Server, nhấn chuột phải index.html > Open with Live Server.

C. ĐƯA WEBSITE LÊN INTERNET
Có thể dùng Firebase Hosting:
1. Cài Node.js.
2. Mở Terminal tại thư mục dự án:
   npm install -g firebase-tools
   firebase login
   firebase init hosting
3. Chọn project Firebase vừa tạo; chọn thư mục public (hoặc dùng thư mục hiện tại theo cấu hình).
4. Chọn cấu hình single-page app: No.
5. Đưa index.html, style.css, app.js vào thư mục public đã chọn.
6. Chạy: firebase deploy --only hosting
7. Mở URL Hosting được cung cấp trên tất cả thiết bị.

D. CÁCH SỬ DỤNG
- Mở cùng URL trên các thiết bị.
- Admin chọn vai trò và nhập mật khẩu 0000. Nhập tên Collector rồi bấm Thêm Collector; mỗi Collector mới tự tạo Cell sau số lớn nhất đang dùng. Xóa Cell không đánh số lại các Cell còn lại. Thêm Curator bằng cách nhập tên. Danh sách chỉ hiển thị các mục đã được thêm.
- Collector chọn vai trò và chọn trực tiếp trên lưới các Cell đã được phân công. Tên Collector hiển thị cùng số Cell.
- Curator chọn tên của mình trong danh sách, chọn Cell có Collector phụ trách, rồi chọn Tay trái/Tay phải và Gửi.
- Culi chọn vai trò Culi (Thịnh), nhập mật khẩu 0000, rồi bật âm thanh cảnh báo và thông báo trình duyệt. Trạng thái âm thanh được đồng bộ giữa các tab; nếu trình duyệt chặn tự phát, hãy bấm bật âm thanh trong từng tab Culi.
- Khi có yêu cầu mới, danh sách cập nhật tự động. Culi bấm Xác nhận để đánh dấu đã tiếp nhận hoặc Xóa để xóa thông báo khỏi hệ thống.
- Nếu đã triển khai Firestore Rules trước đó, hãy dán và Publish lại nội dung file firestore.rules để hỗ trợ Cell động, Curator động và bật quyền xóa.

LƯU Ý QUAN TRỌNG
- Trình duyệt thường chặn âm thanh tự phát. Trạng thái bật được chia sẻ giữa các tab, nhưng mỗi tab có thể cần được bấm “Bật âm thanh cảnh báo” riêng để cho phép phát âm thanh. Tab phải đang mở để nhận cảnh báo âm thanh tức thời.
- Thông báo trình duyệt dùng Notification API. Culi cần cấp quyền bằng nút “Bật thông báo trình duyệt”; trang vẫn cần đang mở để nhận thông báo mới.
- Nếu tab bị đóng hoặc thiết bị mất mạng, Notification API không thể nhận thông báo đẩy. Muốn thông báo khi trình duyệt đóng/cài như app cần bổ sung Firebase Cloud Messaging (FCM) và cấu hình service worker.
- Bản mẫu này dùng đăng nhập ẩn danh để đơn giản hóa. Ai có đường dẫn và truy cập được có thể chọn vai trò; đây chưa phải hệ thống phân quyền danh tính chặt chẽ. Trước khi dùng với dữ liệu nội bộ quan trọng, nên bổ sung đăng nhập/mã truy cập và giới hạn quyền theo vai trò.
- Firestore có thể phát sinh chi phí nếu vượt hạn mức miễn phí. Kiểm tra Usage and billing trong Firebase Console.
