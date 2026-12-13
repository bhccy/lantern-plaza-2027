import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// 일반 빌드: dist/ (Vercel·Cloudflare Pages 정적 배포용)
// 모드 `miniapp`: miniapp/index.html 단일 파일 (외부 요청 0, 오프라인 동작)
export default defineConfig(({ mode }) => {
  const single = mode === 'miniapp';
  return {
    base: './',
    plugins: [react(), ...(single ? [viteSingleFile()] : [])],
    server: { host: true, port: 5173 },
    build: single
      ? {
          outDir: 'miniapp',
          emptyOutDir: true,
          cssCodeSplit: false,
          assetsInlineLimit: 100_000_000,
          target: 'es2020',
        }
      : {
          outDir: 'dist',
          target: 'es2020',
          cssCodeSplit: false,
        },
  };
});
