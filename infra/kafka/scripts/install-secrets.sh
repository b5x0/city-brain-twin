#!/bin/sh
# Copies the generated Kafka credentials from the host (mode 600) into per-service volumes, so each
# non-root container can read its own password and nothing else. Runs once, as root, without network.
set -eu
put() { # source destination uid
  cp "$1" "$2.new"
  chown "$3:$3" "$2.new"
  chmod 400 "$2.new"
  mv -f "$2.new" "$2"
}
BROKER_UID=1000   # appuser in apache/kafka
APP_UID=10001     # app in the layer images
for u in admin twin guardian brain; do
  put "/in/secrets/$u.password" "/out/broker/${u}_password" "$BROKER_UID"
done
put /in/certs/ca.crt     /out/certs/ca.crt     "$BROKER_UID"
put /in/certs/broker.pem /out/certs/broker.pem "$BROKER_UID"
chmod 444 /out/certs/ca.crt
for u in twin guardian brain; do
  put "/in/secrets/$u.password" "/out/$u/$u.password" "$APP_UID"
  put /in/certs/ca.crt "/out/$u/ca.crt" "$APP_UID"
  chmod 444 "/out/$u/ca.crt"
done
echo "KAFKA CREDENTIALS INSTALLED"
