#!/bin/sh
# 배포 전에 실행: 버전 번호를 새로 매겨서 휴대폰이 옛날 파일을 쓰지 않게 함
V=$(date +%Y%m%d%H%M%S)
sed -i -E "s/const VER = '[^']*';/const VER = '$V';/" app.js
sed -i -E "s/app\.js\?v=[^\"]*\"/app.js?v=$V\"/" index.html
sed -i -E "s/(bulletin|bmanage|select|back|backup|liquid)\.js(\?v=[^\"]*)?\"/\1.js?v=$V\"/g" index.html
printf '{"v":"%s"}\n' "$V" > version.json
echo "version $V"
