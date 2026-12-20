# Using the deployed ashby-jobs MCP server

This guide covers connecting an MCP client to the hosted version on Vercel, instead of running the server locally with `npx`.

The hosted server exposes one endpoint:

```
https://ashby-jobs-mcp.vercel.app/mcp
```

Every request must carry a per-user API key in the `Authorization` header. The landing page at the root URL only describes the endpoint.

## 1. Get an API key

An admin creates one key per user. Run this in the repo:

```bash
npm run make-key -- <label>
```

It prints two things:

- The key, starting with `ajm_`. Send it to the user once and do not store it in the repo.
- A record `<label>:<sha256>` to add to `MCP_API_KEYS` on Vercel.

The server stores only the hash, so a lost key cannot be recovered. Make a new one instead.

## 2. Check the server settings on Vercel

Set these in the Vercel project's environment variables:

| Variable | Required | Purpose |
|---|---|---|
| `MCP_API_KEYS` | Yes | Comma-separated `label:sha256` records, one per user. Without it, every request gets a 500. |
| `ASHBY_BOARDS` | Recommended | Default job boards, e.g. `ashby,notion`. Users can still pass `boards` per call. |
| `ASHBY_API_KEY` | Only for applying | Ashby key with `candidatesWrite`. Without it, `apply_to_job` returns the apply URL instead of submitting. |

After changing any variable, redeploy the project so the change takes effect.

## 3. Connect your client

### Claude Code

```bash
claude mcp add --transport http ashby-jobs https://ashby-jobs-mcp.vercel.app/mcp \
  --header "Authorization: Bearer <your-key>"
```

Check that it is connected:

```bash
claude mcp list
```

### Claude Desktop and other clients without remote support

Use the `mcp-remote` bridge in `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "ashby-jobs": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://ashby-jobs-mcp.vercel.app/mcp",
        "--header",
        "Authorization: Bearer <your-key>"
      ]
    }
  }
}
```

Restart the client after editing the file.

### Any client that accepts a URL and headers

- URL: `https://ashby-jobs-mcp.vercel.app/mcp`
- Transport: Streamable HTTP
- Header: `Authorization: Bearer <your-key>`

## 4. Test the endpoint

This request lists the tools. It should return JSON with four tools: `search_jobs`, `get_job`, `match_jobs` and `apply_to_job`.

```bash
curl -s https://ashby-jobs-mcp.vercel.app/mcp \
  -H "Authorization: Bearer <your-key>" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

The server is stateless, so no session ID is needed between calls.

## 5. Troubleshooting

| Response | Meaning | Fix |
|---|---|---|
| `401 Unauthorized: missing or unknown API key` | The header is missing, malformed, or the key has no matching record. | Check the `Bearer ` prefix and that the key matches the record in `MCP_API_KEYS`. |
| `500 MCP_API_KEYS is not set on the server` | The Vercel variable is missing. | Add it and redeploy. |
| `No job boards given` | No `boards` argument and no `ASHBY_BOARDS`. | Set `ASHBY_BOARDS` on Vercel or pass `boards` in the call. |
| `applyManuallyAt` in the `apply_to_job` result | `ASHBY_API_KEY` is not set on Vercel. | Set it, or apply through the returned URL. |

## Revoking access

Remove that user's record from `MCP_API_KEYS` and redeploy. Their key stops working immediately after the redeploy.

## Notes

- Results are cached in memory for 5 minutes per board. The cache lasts only as long as a warm serverless instance.
- `apply_to_job` previews by default and submits only with `confirm: true`. Keep `ASHBY_API_KEY` limited to the users who should be able to submit.
