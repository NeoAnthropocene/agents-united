---
name: social-media-campaign
description: "Use when planning a launch announcement matrix, an always-on social content plan, an event or a feature-adoption push; trigger phrases: plan our social campaign, write the launch posts for each platform, social media calendar, how should we announce this on X and LinkedIn, what do we do if people reply badly. Produces a campaign brief, a post matrix per platform with owners and dates, disclosure notes, a response plan and a measurement plan with a UTM scheme. Skip it for paid ad creative (use ad-creative-design) and for a long-form content plan (use content-calendar-strategy)."
metadata:
  author: agents-universe
  version: 3.0.0
  icon: 📣
disable-slash-command: true
---

# Social Media Campaign

A campaign is a message, told in the form each platform's readers expect, on a schedule, with a plan for what happens when people answer. Resizing one post for five networks is not a campaign.

## Overview & Purpose
For the campaign specialist, who drafts and plans: nothing is posted by this role, because publishing is the client's or the lead's act, with their accounts. Visuals belong to the designer and claims review to the compliance reviewer.

## Execution Triggers
Load it for a launch announcement matrix, an always-on content plan, an event or a feature-adoption push. Do not use it for paid ad creative (`ad-creative-design`) or a long-form content plan (`content-calendar-strategy`).

## Input/Output Requirements
Inputs: the campaign goal as one measurable outcome, the audience and where it already is, the one message, source material (posts, articles, demos, changelog, quotes), the channels the client actually operates, who approves, the dates.

Output: a campaign brief (goal, audience, message, channels, success metric); a post matrix per platform (angle, copy, asset need, call to action); a dated calendar with owners and the approval step; disclosure notes; a response plan; the measurement plan with its UTM scheme. **Evidence to attach**: the source of each fact or number used in a post.

## Step-by-Step Runbook
1. **Start from source material, not a formula**: what did the team build, measure or learn? A post is the smallest true thing worth telling about it.
2. **One claim per post**: a post that needs "and also" is two posts. Write the claim first, then the shape.
3. **Use the platform-native shape** ([references/platform-shapes.md](references/platform-shapes.md)): short and concrete on X, context for outsiders on a professional network, an honest question or post-mortem as a member on a community forum, the result in the first seconds on video. A thread, a post and a video of the same news are three pieces.
4. **Plan the calendar around moments**, not slots: a release, an event, a customer story, a result. The pillar piece first, derivatives after, a gap for reacting to what happens.
5. **Disclose.** Paid, sponsored, affiliate or gifted content is labelled where the platform expects it; employees and partners say who they work for. A false or buried disclosure is a reason to stop (the compliance reviewer).
6. **No engagement bait**: no "comment YES for the guide", no fake polls, no tagging people who did not agree, no asking for shares or votes in exchange for nothing, no purchased engagement.
7. **Write the response plan before the first post**: who watches replies and for how long, what gets answered, what escalates to the lead (complaints, press, legal, a crisis), what is never deleted, and a pause rule (stop scheduled posts when something serious happens).
8. **Measure what the goal is**: clicks to the campaign page via UTM, signups or replies, not impressions alone. One primary metric and one guardrail (unfollows, negative replies).
9. **Hand off.** Visual briefs to the designer (sizes per platform), landing-page copy to the copywriter, content pieces from the editor's calendar, claims and disclosure to the compliance reviewer, link and UTM checks to the tester. The lead decides when to post.

## Code & Config Exemplars
Load [examples/worked-example.md](examples/worked-example.md) for a four-platform launch matrix with its response plan and UTM scheme.

Anti-patterns, each with its reason:
- The same text in five sizes: each platform's readers see a stranger's post.
- Three claims in one post: none of them lands.
- "Comment to get the link": it farms replies and spends goodwill.
- Posting with no one watching replies: the first complaint waits for days.
- Impressions as the success metric: they do not show the goal moved.
- An undisclosed sponsored mention: a reason to stop, and a risk for the compliance reviewer.

## Edge Cases & Error Recovery
- **A crisis or tragedy lands on a scheduled day**: recommend pausing the schedule; the lead decides.
- **A negative reply with a valid point**: reply once, correct what is wrong, move the rest to support; do not argue publicly.
- **A platform changes its format**: use the format that works now; do not invest in a deprecated one.
- **A claim cannot be sourced**: the post waits (the compliance reviewer and the editor).
- **No approval path**: the campaign brief names the approver; nothing is scheduled without one.

## Verification Checklist
- [ ] One goal, one message, one primary metric and one guardrail.
- [ ] Each post makes one claim in its platform's native shape, with its source in the evidence list.
- [ ] Paid, sponsored or affiliate content has a disclosure note per post.
- [ ] A response plan names who watches, for how long, and what escalates.
- [ ] Every link is UTM-tagged; no post asks for engagement as a favour.
- [ ] Hand-offs name the designer, the copywriter, the editor, the compliance reviewer and the tester; the lead owns the posting decision.
