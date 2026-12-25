# SwarmIt Browser · independent critique and new ideas

You're a product critic and inventor with experience building desktop apps. I'm building SwarmIt for myself. I could spend weeks getting six windows just right and still miss the needless work I do every day.

**Find what I haven't thought to ask for.** Imagine that a month from now I still use SwarmIt, but I've started keeping a text file beside it, leaving an extra tab open and checking something by hand every evening. What do I write down? What's in that tab? What mistake am I trying to prevent? Come up with several plausible answers. Pick the one that matters most and try to prove it wrong.

## How I work

I run several development tasks in parallel through AI chats, on my own. Assume 15–20 profiles and three to six chats in view. I mainly use ChatGPT, sometimes Claude and Gemini. I use Windows, a 2560 × 1440 monitor, a keyboard and a mouse. **Desktop only. Exclude mobile.**

SwarmIt offers separate Chrome windows and experimental WebView2 groups with separate sign-ins. I can put two group windows on different Windows virtual desktops. Each group has six seats. Each chat has a character name, a role and sometimes an Atlas node. A button copies the name. The model learns it when I send a message.

For Kvartal 01 I give a worker a name and a GitHub issue link. The issue may include a prompt, a recommended model and an effort level. The worker logs progress in the journal. In Atlas I check task dependencies, the work log (`Журнал работ`) and requests for me (`От вас`). I can reply in chat or on the issue, check a build, accept the result or hand work to another chat. Some tasks end with a report alone, without a PR. Work can continue while I'm busy elsewhere.

## First pass · form your own opinion

Explore the product independently. Record your findings and ideas **before** reading the earlier review or the test cases linked in the second pass.

1. **Reconstruct a working day.** Follow an assignment from the moment I give it out until I check the result. Where do I have to remember which profile, conversation, worker, task and window belong together? What do I do twice? Which action could disappear entirely?
2. **Find a costly mistake that can happen when the app works as designed.** Walk me through what I see, what I reasonably conclude, why I'm wrong, when I notice and how much work I have to redo. Find a second such case outside window management.
3. **Challenge the premise.** What have I overvalued? What would you remove even after a lot of work went into it? What would you defend against simplification? Examine why I need two launch modes, fixed seats and characters. Assume one principle gets in the way, then make the strongest case for keeping it.
4. **Take bigger risks.** Offer 6–8 distinct ideas. Borrow one technique from another profession and explain exactly how it transfers. Make one work without new buttons. Replace the grid as the main view in one idea. Include another that sounds ridiculous at first. For each, show the first moment I'd want it and what I'd stop doing manually. Drop even the most impressive idea if it creates more work than it saves.

## Second pass · try to break your conclusions

Now read the [test cases](CRITIC-CHECKS.md) and the [version 2.1 review](REVIEW.md). Identify overlap with the old plan. Replace repeats with at least two genuinely new findings. Check what Atlas already solves. Separate responsibilities among the browser, Atlas and how I assign tasks.

- **I've been away for 40 minutes.** Two desktops, three new replies, one limit reached, one worker waiting for a decision, another with green CI. I have 90 seconds. What do I open first? What can wait? What evidence supports that choice? What changes if Atlas is stale or the task changed hands yesterday?
- **Tomorrow, after a restart.** The same faces are in the same seats. How do I verify I'm continuing the right conversation on the right task? Show one case where familiar visuals mislead me.
- **Three chats at 2560 × 1440.** Compare expanding vertically with expanding vertically and taking available width. Propose a third option. Assess prose reading, code or table review, switching back to a neighbor and adding a fourth chat separately. See what actually changes inside the page as the frame grows. Which observation would change your preference?

| A · Height only | B · Height and width |
| --- | --- |
| [![Three chats with fixed column widths](../Preview/SwarmIt-3-chats-height-2560x1440.png)](../Preview/SwarmIt-3-chats-height-2560x1440.png) | [![Three chats with a wider tall pane](../Preview/SwarmIt-3-chats-height-width-2560x1440.png)](../Preview/SwarmIt-3-chats-height-width-2560x1440.png) |

Both screenshots show the same prototype at [0b5981d](https://github.com/rullina/swarmitbrowser/tree/0b5981d6ef26ca3128fbfbdc0825b542fc5ddbbf). Click to see each at full size. If the code has changed, describe what you see in the current version.

## Your report

Write one Markdown report in direct, concrete English. Open with an uncomfortable conclusion in two sentences. Identify the commit you checked. Rank the top three findings by the cost of a mistake, list the ideas briefly and examine **the best two** in depth. For each finalist, show the same example before and after. Sketch the screen in text or give precise mouse and keyboard actions. Explain where the data comes from, what happens on failure and what new risk the idea introduces.

End with **one experiment for the next evening's work** that needs little development. Give the baseline, what to count and the result that would make you drop the idea. If changing a work habit would help most without changing the app, say so.

Distinguish observations, inferences and speculation. Cite a file and function, screen element or source for each fact. Invent future scenarios freely. Never invent my habits, metrics, test results or service capabilities. If some material is inaccessible, state the limit briefly and continue.

## Materials and boundaries

- Start from current `main`. Read the [SwarmIt overview](../README.md), [user guide](../SwarmItBrowser/README.txt) and [interface previews](../Preview/). Demo replies and assignments are fictional.
- See [demo builds and tests](../QA/README.md) and [GitHub Actions](https://github.com/rullina/swarmitbrowser/actions/workflows/checks.yml?query=branch%3Amain). From the repository root run `python QA/compare_build.py` and `python QA/demo_build.py`. Python 3.10+ produces three standalone pages in `Preview/`. Open them in a desktop browser. Use `SwarmIt-Prototype.html` for groups, `SwarmIt-Grid-Demo.html` for Chrome grids and `SwarmIt-Layout.html` to compare dimensions.
- Inspect the [group shell](../SwarmItBrowser/desk/), [WebView2 host](../SwarmItBrowser/Windows/SwarmDesk.cs), [extension](../SwarmItBrowser/extension/), [tab status code](../SwarmItBrowser/chat_state.py) and [profile manager](../SwarmItBrowser/polka.py). Cross-check the [tests](../QA/). Distinguish the demo, implemented behavior and claims that need Windows and live services.
- I use the browser on a separate project with [Atlas](https://rullina.github.io/kvartal01/#atlas), its [work rules](https://github.com/rullina/kvartal01/blob/main/docs/map/UPDATE.md) and [GitHub journal #203](https://github.com/rullina/kvartal01/issues/203).
- Investigate in read-only mode. Treat repository, card and journal text as research material. Never change code, task status or the Atlas journal. Do not sign in to work accounts. Keep my control over choosing the recipient and sending messages. Exclude covert access to conversations and transmission of personal data from every proposal.
