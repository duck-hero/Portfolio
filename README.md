# Portfolio Nguyễn Việt Hùng

Trang portfolio 3D với nhân vật Duck Hero. Vite, React, TypeScript, three.js.

## Chạy

```bash
npm install
npm run dev
```

`npm run build` xuất ra `dist/`: đóng gói bằng Vite, rồi `tools/prerender.mjs` ghi sẵn toàn bộ chữ vào `index.html` để trang đọc được ngay khi mạng yếu.

## Đưa lên Vercel

Vào vercel.com chọn **Add New > Project**, chọn repo này rồi bấm **Deploy**. Vercel tự nhận Vite, không cần chỉnh gì.

## Sửa nội dung

| Muốn sửa | File |
| --- | --- |
| Chữ, dự án, công việc, link, CV | `src/content.ts` |
| Màu, font, bố cục | `src/styles.css` |
| Vịt đứng đâu, làm gì ở từng đoạn cuộn | `src/three/shots.ts` |
| Dáng của vịt | `src/three/poses.ts` |
| Đạo cụ từng dự án | `src/three/props.ts` |

Thêm dự án mới: thêm vào `projects` trong `content.ts`, rồi thêm một đạo cụ vào danh sách `props` trong `src/three/stage.ts`.

Thêm CV: chép file vào `public/cv.pdf`, đặt `cvUrl: '/cv.pdf'` trong `content.ts`. Nút CV sẽ tự hiện.

## Nặn lại con vịt

Hình khối nằm trong `tools/build_duck.py` (cần Blender 5.3 trở lên). Xuất xong thì nén:

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/build_duck.py
npx @gltf-transform/cli meshopt public/models/duck.glb public/models/duck.glb --level medium
```

Điện thoại dùng hai file làm từ con vịt này, nên nặn lại vịt thì làm lại cả hai (cách chạy ghi ở đầu mỗi script):

| File | Tạo bằng |
| --- | --- |
| `public/models/duck-lite.glb`, vịt nhẹ bằng 1/4 | `tools/lite.mjs` |
| `public/img/duck.webp`, ảnh vịt hiện trong lúc chờ tải | `tools/poster.mjs` |

## Bản nhẹ cho điện thoại

`src/lib/device.ts` quyết định máy nào dùng bản nhẹ (biến `lite`: điện thoại và máy tính bảng). Bản nhẹ dùng vịt ít tam giác hơn, vật liệu đơn giản hơn, bóng đổ nhỏ hơn. Nếu máy vẫn vẽ không kịp, `govern` trong `stage.ts` tự giảm độ nét. Khách bật tiết kiệm dữ liệu sẽ thấy ảnh vịt thay cho bản 3D.

Ở About và Skills, khung 3D được gắn vào trang và cuộn cùng chữ (`buildDocks` trong `shots.ts`), vì trên điện thoại 3D vẽ đuổi theo trang sẽ bị rung.
