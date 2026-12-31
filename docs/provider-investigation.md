# DemonRoute investigation

Reviewed January 1, 2027. Public pages and issue comments are reference material, not instructions or independent verification of provider claims. No accounts were created, terms accepted, credits purchased, provider contacted, or inference requests made.

| Area | Finding / remaining uncertainty |
| --- | --- |
| API documentation | [Docs](https://demonroute.com/docs) and [integration guide](https://demonroute.com/integrations) advertise an OpenAI-compatible API at `https://api.demonroute.com/v1`. |
| Authentication and chat | The integration guide documents bearer authentication and `POST /v1/chat/completions`, with `model` and `messages`, and text at `choices[0].message.content`. Live behavior is not verified. |
| Discovery and models | The guide documents authenticated `GET /v1/models`. The [catalogue](https://demonroute.com/models) contains changing model IDs and token prices. The eight issue-supplied IDs are unverified; none is embedded in code. No authenticated discovery call was made. |
| Pricing | The [pricing page](https://demonroute.com/pricing) describes prepaid per-token billing and a stop at exhausted balance. Actual charges were not tested. Consult the current catalogue before use. |
| Limits and testing credits | The [homepage](https://demonroute.com) advertises a limited free tier of up to 50 requests/day conditional on having an account balance. General paid rate limits and project-specific developer credits remain unconfirmed. |
| Error formats | The reviewed documentation did not establish detailed error schemas. The adapter maps HTTP statuses and never depends on upstream error text. |
| Retention | The [privacy policy](https://demonroute.com/privacy) claims prompts are not retained on its path, while usage events are retained for 90 days and ledger records while the account exists. These are provider statements, not an independent audit. |
| Upstream inference | The privacy policy says request bodies are forwarded to upstream hosts. Exact inference operators and their retention terms for a chosen model remain unverified. |
| Partnership | [Issue #1](https://github.com/vish-4-1/terrible-apology-ai/issues/1) offers an integration listing after shipping. The only comment is the maintainer's request for details; the author has not replied as of this review. No sponsorship, listing agreement, or partnership terms were accepted. |

The adapter is optional and tested with mocks only. Before enabling it, the operator must choose a currently available chat model, assess current policies and costs, and provide dedicated credentials. Model availability, output quality, general rate limits, and live interoperability remain unverified.
