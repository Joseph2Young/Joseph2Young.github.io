/* Service Worker: 站点壳 stale-while-revalidate + 数据文件网络优先(失败回退缓存)
   目的: 重复访问秒开(壳直接走缓存), 数据仍尽量拿到最新, 断网时用上次快照。 */
var CACHE = 'quantos-shell-v1';
var SHELL = ['./', 'theme.css', 'manifest.webmanifest'];
var DATA = ['dashboard_data.json', 'nav_history.json', 'nav_cms.json', 'etf_history.json'];

self.addEventListener('install', function(e){
  e.waitUntil(
    caches.open(CACHE).then(function(c){ return c.addAll(SHELL); }).catch(function(){}).then(function(){
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function(e){
  e.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.filter(function(k){ return k!==CACHE; }).map(function(k){ return caches.delete(k); }));
    }).then(function(){ return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function(e){
  var req = e.request;
  if(req.method !== 'GET') return;
  var url = new URL(req.url);
  if(url.origin !== self.location.origin) return;  /* 腾讯行情等外站请求不拦截 */
  var path = url.pathname.replace(/^.*\//, '');
  var isData = DATA.indexOf(path) >= 0;

  if(isData){
    /* 数据: 网络优先(浏览器 HTTP 缓存仍生效), 失败回退缓存 */
    e.respondWith(
      fetch(req).then(function(res){
        if(res && res.ok){
          var copy = res.clone();
          caches.open(CACHE).then(function(c){ c.put(req, copy); });
        }
        return res;
      }).catch(function(){
        return caches.match(req).then(function(hit){ return hit || Response.error(); });
      })
    );
    return;
  }

  /* 站点壳/静态资源: 先给缓存(秒开), 后台更新缓存供下次使用 */
  if(req.mode === 'navigate' || path === '' || path === 'index.html'){
    e.respondWith(
      caches.match('./').then(function(hit){
        var net = fetch(req).then(function(res){
          if(res && res.ok){
            var copy = res.clone();
            caches.open(CACHE).then(function(c){ c.put('./', copy); });
          }
          return res;
        }).catch(function(){ return hit; });
        return hit || net;
      })
    );
    return;
  }
  e.respondWith(
    caches.match(req).then(function(hit){
      var net = fetch(req).then(function(res){
        if(res && res.ok){
          var copy = res.clone();
          caches.open(CACHE).then(function(c){ c.put(req, copy); });
        }
        return res;
      }).catch(function(){ return hit; });
      return hit || net;
    })
  );
});
