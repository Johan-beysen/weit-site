---
title: "Software Security Watchdog"
category: "security / automation"
year: 2026
summary: "Most software is built from parts made by others. This watchdog checks every day whether those parts contain known security flaws, and raises the alarm when needed. Built from existing, open building blocks and just enough custom code to make it work the way I want."
stack: ["Cloudflare Workers", "TypeScript", "Cloudflare D1", "CycloneDX", "OWASP cdxgen", "OSV.dev", "GitHub Actions", "Discord"]
---

## The problem

Only a small part of a modern website or application is your own code. The rest is packages written by others, which in turn use packages written by others. Across my six projects, that adds up to almost 800.

What is safe today can have a known vulnerability tomorrow, without a single character of your project changing. So the question is not only "is this secure at delivery?", but also: **who notices when that changes?**

<figure>
  <img src="/projects/software-security-waakhond/hoe-het-werkt-en.webp" alt="Diagram: the ingredient list of your project and a database of known flaws feed the Software Security Watchdog, which compares them every day and produces a notification, a dashboard and an action item" width="640" height="400" loading="lazy" />
  <figcaption>How it works, in one picture.</figcaption>
</figure>

## First, look at what already exists

Building it myself is not the first reflex. Good solutions exist, so the first question is whether one of them fits.

| Option | Consideration |
|-------|------|
| OWASP Dependency-Track | Mature open source platform for SBOM management, but with its own server and database to maintain. Too heavy for a handful of projects. |
| GitHub Dependabot | Proposes updates right in the repository, but works per repository. I want one overview, including projects that are not on my account. |
| Commercial scanners | Plenty of features, reporting and support, but also another platform, another account, and a way of working that comes with it whether you like it or not. |

Dependabot stayed, because it does a fine job of proposing updates. What was missing was the overview: one place, one message, at a time that suits me.

## Existing building blocks, WeIT sauce

The hard work has already been done by people who are better at it. Building my own vulnerability database or SBOM format would be a waste of time. What I did write myself is the part that connects everything and adapts to the way I work.

| Building block | Role |
|------|------|
| CycloneDX | Open standard for the SBOM, the ingredient list of your software. |
| OWASP cdxgen | Generates that list automatically from the project. |
| OSV.dev | Open database of known vulnerabilities, per package and version. |
| Cloudflare Workers + D1 | Runs the daily scan and keeps the history. No server to maintain. |
| Cloudflare Access | Keeps the dashboard private. |
| Discord and GitHub Issues | Notifications in places I already look at. |

The sauce is in the details:

- **One alert, no repeats.** A vulnerability is reported once, unless it turns up again after the fix has been applied.
- **A solution, not just a problem.** Every alert shows the severity and, if there is one, the version that fixes it.
- **A daily status per project.** Even when everything is fine, I get a message with an overview per project. If it stays quiet, I know something is broken.
- **Not checked is not the same as safe.** If a project cannot be retrieved, the message says so and gives the reason. Open vulnerabilities are not quietly ticked off as resolved.
- **Notifications when I want them.** They arrive in my own channel, once a day, at a time that suits me. That way alerts can stay on without getting in my way.
- **Also what falls outside the lines.** A script loaded straight from a CDN is not in any package list. I can add parts like that to the SBOM myself, so they simply get checked along with the rest.
- **A memory.** A private dashboard shows what is open, what has been resolved and how that evolves. With a button to scan again right away, because after an update I do not want to wait until tomorrow.

<figure>
  <img src="/projects/software-security-waakhond/melding.webp" alt="Example of two notifications: a critical vulnerability in a project called webshop with the version that fixes it, and the daily overview with a status per project" width="720" height="392" loading="lazy" />
  <figcaption>What a notification looks like (in Dutch). Recreated example with fictional projects.</figcaption>
</figure>

<figure>
  <img src="/projects/software-security-waakhond/dashboard.webp" alt="Dashboard with the number of open and resolved vulnerabilities, the breakdown by severity, the trend over time and the details per project" width="1100" height="1030" loading="lazy" />
  <figcaption>The dashboard (in Dutch), with fictional projects and figures.</figcaption>
</figure>

## The SBOM maintains itself

Monitoring is only as good as the list it checks. An SBOM you have to update by hand is outdated within a month. That is why keeping it current is part of the workflow itself.

**In a new project**, the SBOM is part of the basic setup, just like version control. The generation script, the check on every commit and the GitHub Action go in right away. After that, one line of configuration adds the project to the daily scan.

**When an existing project changes**, this happens:

1. A dependency is added, updated or removed.
2. A pre-commit hook notices, regenerates the SBOM and includes it in the same commit.
3. A GitHub Action repeats that check after the push, in case the hook was not active.
4. The next daily scan automatically uses the new list.

The SBOM only changes when the dependencies really change. That keeps the history readable, and a difference actually means something.

## What it delivers

The first scans turned up 111 findings in total, across all projects. By the end of that same day, the counter was at zero. Not because the tool fixes anything, but because it became clear what had to be done and in which project.

## Why this project

Tools should adapt to you, not the other way around. Sometimes that means an existing package, sometimes custom work, and often something in between: solid existing parts, with just enough work of your own to make them fit.

## Status

In daily use. New projects are included by default.
