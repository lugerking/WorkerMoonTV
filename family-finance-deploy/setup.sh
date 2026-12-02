#!/usr/bin/env bash
# family-finance 自托管一键部署脚本（Ubuntu/Debian）
# 用法: sudo bash setup.sh
set -euo pipefail

APP_DIR="/opt/family-finance"
NODE_PREFIX="/usr/local"

echo "==> 1. 检查/安装 Node.js (>=18)"
if ! command -v node >/dev/null 2>&1 || [ "$(node -v | sed 's/v\([0-9]*\).*/\1/')" -lt 18 ]; then
  echo "    安装 Node.js 20 LTS (npmmirror)"
  curl -fsSL https://registry.npmmirror.com/-/binary/node/v20.18.1/node-v20.18.1-linux-x64.tar.xz -o /tmp/node.tar.xz
  mkdir -p "$NODE_PREFIX"
  tar -xJf /tmp/node.tar.xz -C "$NODE_PREFIX" --strip-components=1
  rm -f /tmp/node.tar.xz
fi
echo "    node=$(node -v) npm=$(npm -v)"

cd "$APP_DIR"

echo "==> 2. 安装依赖 (wrangler)"
npm install --registry=https://registry.npmmirror.com --no-audit --no-fund

echo "==> 3. 导入 D1 数据 (本地 SQLite)"
npx wrangler d1 execute DB --local --config wrangler.toml --file=family-finance-db.sql -y

echo "==> 4. 安装 systemd 服务"
NPX_PATH="$(command -v npx)"
sed -i "s|ExecStart=.*|ExecStart=${NPX_PATH} wrangler dev --config $APP_DIR/wrangler.toml --ip 0.0.0.0 --port 8787|" family-finance.service
cp -f family-finance.service /etc/systemd/system/family-finance.service
systemctl daemon-reload
systemctl enable family-finance
systemctl restart family-finance

sleep 5
echo "==> 5. 状态检查"
systemctl --no-pager -l status family-finance | head -12 || true
echo
curl -s -o /dev/null -w "本机首页 HTTP: %{http_code}\n" http://127.0.0.1:8787/
echo "部署完成：http://$(hostname -I | awk '{print $1}'):8787"
