# Portfolio Nguyễn Việt Hùng

Trang portfolio 3D với nhân vật Duck Hero. Vite, React, TypeScript, three.js.

## Chạy

```bash
npm install
npm run dev
```

`npm run build` xuất ra `dist/`.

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

Thêm dự án mới: thêm vào `projects` trong `content.ts`, rồi thêm một đạo cụ vào danh sách `props` trong `src/three/Stage.tsx`.

Thêm CV: chép file vào `public/cv.pdf`, đặt `cvUrl: '/cv.pdf'` trong `content.ts`. Nút CV sẽ tự hiện.

## Nặn lại con vịt

Hình khối nằm trong `tools/build_duck.py` (cần Blender 5.3 trở lên). Xuất xong thì nén:

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/build_duck.py
npx @gltf-transform/cli meshopt public/models/duck.glb public/models/duck.glb --level medium
```
