SANDBOX_ID=$(curl -s https://vgncloud.com/sandbox/v1/sandboxes \
  -H "Authorization: Bearer $VGN_SANDBOX_KEY" \
  -d '{"template": "python", "ttl_seconds": 600}' | grep -o 'sbx_[0-9a-f]*' | head -n 1)

curl -s "https://vgncloud.com/sandbox/v1/sandboxes/$SANDBOX_ID/exec" \
  -H "Authorization: Bearer $VGN_SANDBOX_KEY" \
  -d '{"cmd": "echo $((6 * 7))"}'

curl -s -X DELETE "https://vgncloud.com/sandbox/v1/sandboxes/$SANDBOX_ID" \
  -H "Authorization: Bearer $VGN_SANDBOX_KEY"
