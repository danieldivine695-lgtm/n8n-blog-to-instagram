# Blog Articles to Instagram

Turns new blog articles into branded Instagram posts and Stories, published only after approval.

Built by Divine Iweajunwa with **Claude Code** and **n8n**.

## How it works

Every morning: new articles from the RSS feed (not seen before, at most 3 days old) are read in full, and Claude writes a caption with a call to action, up to 5 hashtags, alt text and 3-5 Story slides, using only facts from the article.
- branded 4:5 post and 9:16 Story images are made with Cloudinary fetch URLs (article image + brand text and colour)
- every draft is saved as **pending** in **Instagram drafts** and emailed with an approval link; the link opens a preview page with Approve / Reject buttons (a POST, so email link scanners cannot approve)
- every 30 minutes approved drafts are locked as **publishing**, then posted through the Instagram API; statuses: pending, approved, rejected, publishing, published, story_failed, failed

## Flow

Pink steps start the workflow. Orange steps use AI.

```mermaid
flowchart TD
  n1(["Every day at 8am"]):::trigger
  n2(["Run by hand"]):::trigger
  n3["Settings"]
  n4["Create drafts table"]
  n5["Read the feed"]
  n6["Load saved drafts"]
  n7["Pick new articles"]
  n8["Fetch article page"]
  n9["Prepare request"]
  n10["Claude: write the post"]:::ai
  n11["Build draft"]
  n12["Save draft"]
  n13{"Waiting for approval?"}
  n14["Gmail: ask for approval"]
  n15["Gmail: draft failed"]
  n16(["Approval link"]):::trigger
  n17["Find draft"]
  n18["Approval page"]
  n19["Show page"]
  n20(["Approval decision"]):::trigger
  n21["Find draft for decision"]
  n22["Decide"]
  n23{"Change it?"}
  n24["Status row"]
  n25["Save decision"]
  n26["Show result"]
  n27(["Every 30 minutes"]):::trigger
  n28["Approved drafts"]
  n29["Lock row"]
  n30["Mark publishing"]
  n31["Post: create container"]
  n32["Post: publish"]
  n33["Story slides"]
  n34["Story: create container"]
  n35["Story: publish"]
  n36["Published rows"]
  n37["Save published"]
  n38{"Any Story failed?"}
  n39["Gmail: Story failed"]
  n40["Post failed"]
  n41["Save failure"]
  n42["Gmail: post failed"]
  n1 --> n3
  n1 --> n5
  n2 --> n3
  n2 --> n5
  n3 --> n4
  n5 --> n6
  n6 --> n7
  n7 --> n8
  n8 --> n9
  n9 --> n10
  n10 --> n11
  n11 --> n12
  n11 --> n13
  n13 -->|yes| n14
  n13 -->|no| n15
  n16 --> n3
  n16 --> n17
  n17 --> n18
  n18 --> n19
  n20 --> n3
  n20 --> n21
  n21 --> n22
  n22 --> n23
  n23 -->|yes| n24
  n23 -->|no| n26
  n24 --> n25
  n24 --> n26
  n27 --> n3
  n27 --> n28
  n28 --> n29
  n29 --> n30
  n29 --> n31
  n31 --> n32
  n31 --> n40
  n32 --> n33
  n32 --> n40
  n33 --> n34
  n34 --> n35
  n35 --> n36
  n36 --> n37
  n36 --> n38
  n38 -->|yes| n39
  n40 --> n41
  n40 --> n42
  classDef trigger fill:#fde8e4,stroke:#ea4b71,color:#1f1f1f
  classDef ai fill:#f6e7d8,stroke:#d97757,color:#1f1f1f
```

## Connections it needs

| Credential | n8n type | Used by |
| --- | --- | --- |
| Claude API key (x-api-key) | Header Auth | Claude: write the post |
| Gmail (client account) | Gmail OAuth2 | Gmail: ask for approval, Gmail: draft failed, Gmail: Story failed, Gmail: post failed |
| Meta access token (Bearer) | Header Auth | Post: create container, Post: publish, Story: create container, Story: publish |

## Setup

1. Download [`workflow.json`](workflow.json).
2. In n8n, create a new workflow, open the **⋯** menu and choose **Import from file**.
3. Open each step that is missing a credential and choose your own.
4. Open the **Settings** step and replace the sample company details, ids and limits.
5. Use the **Run by hand** trigger to start it once without waiting for the schedule.
6. Check the results, then switch the workflow on.

**What to prepare:** Header Auth for Claude (`x-api-key`) and for Meta (`Authorization: Bearer <token>` with instagram_content_publish), Gmail OAuth2, Cloudinary cloud name. Stories cannot carry link stickers through the API, so slides point to the link in bio.

The workflow was built on n8n 2.50. It comes switched off, with sample company details and no saved credentials.

## Code and tests

| File | What is in it |
| --- | --- |
| [`workflow.json`](workflow.json) | The importable workflow (42 steps) |
| [`logic.js`](logic.js) | The functions inside the Code steps |
| [`test.js`](test.js) | 10 tests on fictional sample data, with mocked API answers |

```bash
npm test
```
