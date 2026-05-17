// ══════════════════════════════════════════════════════
//  SERVICE WORKER – Vườn Mai Hữu Đức Chấm Công PWA
//  Phiên bản: 2.0
//  Chiến lược: Cache First (offline hoàn toàn)
// ══════════════════════════════════════════════════════

const CACHE_NAME = 'vuon-mai-v2';

// Danh sách file cần cache để dùng offline
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  // Google Fonts (cache lần đầu, dùng offline sau)
  'https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@300;400;500;600;700;800&family=Playfair+Display:ital,wght@0,700;1,500&display=swap',
];

// ── CÀI ĐẶT: Cache tất cả assets ──────────────────────
self.addEventListener('install', event => {
  console.log('[SW] Đang cài đặt...');
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      console.log('[SW] Đang cache assets...');
      // Cache từng file, bỏ qua nếu lỗi (VD: offline khi cài)
      return Promise.allSettled(
        ASSETS_TO_CACHE.map(url =>
          cache.add(url).catch(err => console.warn('[SW] Không cache được:', url, err))
        )
      );
    }).then(() => {
      console.log('[SW] ✅ Cài đặt xong!');
      return self.skipWaiting(); // Kích hoạt ngay lập tức
    })
  );
});

// ── KÍCH HOẠT: Xóa cache cũ ───────────────────────────
self.addEventListener('activate', event => {
  console.log('[SW] Đang kích hoạt...');
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames
          .filter(name => name !== CACHE_NAME)
          .map(name => {
            console.log('[SW] Xóa cache cũ:', name);
            return caches.delete(name);
          })
      );
    }).then(() => {
      console.log('[SW] ✅ Kích hoạt xong – app sẵn sàng offline!');
      return self.clients.claim();
    })
  );
});

// ── FETCH: Cache First → Network Fallback ─────────────
self.addEventListener('fetch', event => {
  // Chỉ xử lý GET requests
  if (event.request.method !== 'GET') return;

  // Bỏ qua các request không phải http/https
  if (!event.request.url.startsWith('http')) return;

  event.respondWith(
    caches.match(event.request).then(cachedResponse => {
      // ✅ Có trong cache → trả về ngay (hoạt động offline)
      if (cachedResponse) {
        // Đồng thời cập nhật cache trong nền (stale-while-revalidate)
        const fetchPromise = fetch(event.request).then(networkResponse => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then(cache => {
              cache.put(event.request, responseClone);
            });
          }
          return networkResponse;
        }).catch(() => {}); // Không cần xử lý lỗi network khi đã có cache

        return cachedResponse;
      }

      // ❌ Không có cache → lấy từ mạng và cache lại
      return fetch(event.request).then(networkResponse => {
        // Chỉ cache response hợp lệ
        if (!networkResponse || networkResponse.status !== 200 || networkResponse.type === 'error') {
          return networkResponse;
        }

        const responseClone = networkResponse.clone();
        caches.open(CACHE_NAME).then(cache => {
          cache.put(event.request, responseClone);
        });

        return networkResponse;
      }).catch(() => {
        // Hoàn toàn offline và không có cache
        // Trả về trang chính nếu có thể
        if (event.request.headers.get('accept')?.includes('text/html')) {
          return caches.match('./index.html');
        }
        // Trả về response lỗi thân thiện
        return new Response(
          JSON.stringify({ error: 'Không có kết nối mạng và dữ liệu chưa được cache' }),
          { headers: { 'Content-Type': 'application/json' } }
        );
      });
    })
  );
});

// ── NHẬN TIN NHẮN TỪ APP ──────────────────────────────
self.addEventListener('message', event => {
  // Cho phép app yêu cầu update SW thủ công
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }

  // Thông báo version hiện tại
  if (event.data && event.data.type === 'GET_VERSION') {
    event.ports[0].postMessage({ version: CACHE_NAME });
  }
});
