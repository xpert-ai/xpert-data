#!/bin/sh
set -eu

# The upstream entrypoint has rendered nginx.conf before invoking this command.
# Permit ordinary data files and plugin archives; nginx otherwise defaults to 1 MB.
sed -i '/^http {/a\  client_max_body_size 50m;' /etc/nginx/nginx.conf
nginx -t
exec nginx -g 'daemon off;'
