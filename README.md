# ashby-jobs-mcp

An [MCP](https://modelcontextprotocol.io) server that finds, filters, matches and applies to jobs on [Ashby](https://developers.ashbyhq.com) job boards. Works with Claude Code, Claude Desktop, and any other MCP client.

Ashby has no global job search, so you name the company job boards to search. A board name is the part after `jobs.ashbyhq.com/`, for example `ashby` in `https://jobs.ashbyhq.com/ashby`.

## Tools

| Tool | What it does |
|---|---|
| `search_jobs` | Filter jobs by keywords, title, department, team, location (including secondary locations), workplace type, employment type, recency, maximum years of experience, and minimum salary. |
| `get_job` | Full description and details for one job. |
| `match_jobs` | Filters jobs, then ranks them against a candidate profile. Score: skills 50, target role 20, experience 15, location 10, salary 5. Each result includes reasons, matched skills and missing skills. |
| `apply_to_job` | Submits an application through Ashby's `applicationForm.submit`. Previews by default and submits only with `confirm: true`. Without an API key it returns the job's apply URL. |

## Hosted version

A deployed copy on Vercel serves the same tools at `/mcp` over Streamable HTTP, with a per-user API key. See [docs/using-the-deployed-server.md](docs/using-the-deployed-server.md) for setup.

## Install

Requires Node.js 22 or later (tested on 22, 24 and 26).

**Claude Code** (no clone needed):

```bash
claude mcp add ashby-jobs -e ASHBY_BOARDS=ashby,notion -- npx -y github:paymatrix-tech/ashby-jobs-mcp
```

**Other MCP clients** (e.g. Claude Desktop, `claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "ashby-jobs": {
      "command": "npx",
      "args": ["-y", "github:paymatrix-tech/ashby-jobs-mcp"],
      "env": { "ASHBY_BOARDS": "ashby,notion" }
    }
  }
}
```

`npx` fetches the package and its `prepare` script builds it.

## Configuration

| Variable | Required | Purpose |
|---|---|---|
| `ASHBY_BOARDS` | No | Default boards to search, comma-separated. Tools also accept a `boards` argument. |
| `ASHBY_API_KEY` | No | Ashby API key with `candidatesWrite`. Only needed for `apply_to_job`. |

## Example prompts

- "Find remote backend jobs on the ashby and notion boards that need at most 3 years of experience."
- "Match these jobs to my profile: Java, Spring Boot, Kafka, PostgreSQL, 4 years of experience, remote OK."
- "Show me the full description of job X."

## Applying

`apply_to_job` needs an Ashby API key issued by an Ashby admin with the `candidatesWrite` permission. The form field `path` values come from each job's application form, so the caller must supply them. Calling the tool without `confirm: true` shows the payload and submits nothing.

Keep `ASHBY_API_KEY` out of shared configs and commits.

## Notes and limits

- Experience filtering is a heuristic. It takes the smallest "N years" figure in the job description, because Ashby has no structured experience field.
- Ashby's docs do not state rate limits or whether the job board endpoint needs authentication. It worked without a key during testing.
- Results are cached in memory for 5 minutes per board.
- Candidate profiles are passed in with each call. The server stores nothing.

## Development

```bash
git clone https://github.com/paymatrix-tech/ashby-jobs-mcp
cd ashby-jobs-mcp
npm install     # also builds via prepare
npm test        # builds, then runs unit tests
npm run dev     # run from source with tsx
```

## License

[MIT](LICENSE)
