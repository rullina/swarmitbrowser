# Second pass · test your initial findings

First complete the independent pass in the [critic's brief](CRITIC.md). Then compare your findings with these cases. Revise a favorite idea if the evidence undermines it. If a single action already solves the problem, show it. You needn't file a separate report for each item.

## One status, two decisions

Under the [Atlas rules](https://github.com/rullina/kvartal01/blob/main/docs/map/UPDATE.md), a worker can deliver a result and ask the owner to check it. The journal event is Delivered (`ГОТОВО`) and the card shows Result delivered (`Результат передан`). Only the owner can mark the result Accepted (`ПРИНЯТО`). CI status and PR merges are independent.

These fictional states show the same card. The markup is abbreviated from [renderLive in the published Atlas](https://github.com/rullina/kvartal01/blob/gh-pages/index.html). Evaluate each state separately.

~~~html
<div id="live-cards">
  <button class="live-card" id="live-job-issue-350" data-status="Результат передан">
    <strong>Гуслик 2 · Маршрут NPC</strong>
    <small>Результат передан · Отчёт приложен</small>
  </button>
</div>
~~~

~~~html
<div id="live-cards">
  <button class="live-card" id="live-job-issue-350" data-status="Результат передан" data-waiting>
    <strong>Гуслик 2 · Маршрут NPC</strong>
    <small>От вас · Пройдите маршрут в сборке и укажите место задержки в задаче.</small>
  </button>
</div>
~~~

Both cards refer to the NPC route. The first says “Result delivered · Report attached.” The second asks the owner to play the route in the build and report where the delay occurs in the issue.

For both examples the [card reader](../SwarmItBrowser/desk/atlas.js) at [0b5981d](https://github.com/rullina/swarmitbrowser/tree/0b5981d6ef26ca3128fbfbdc0825b542fc5ddbbf) returns the same name, status and code `issue-350`. Atlas itself shows the difference. Check `ReadAtlas` and `Poll` in the [WebView2 host](../SwarmItBrowser/Windows/SwarmDesk.cs). When does losing this information actually cost the owner time? When would a separate chat alert merely duplicate the Atlas request for the owner (`От вас`)?

## Three more checks

1. **Whose result is it?** Consider two tasks assigned to one name. Then consider project node `М2`, work code `issue-350` and a linked PR with a different number. Trace what the code calls `node` at each step, how it selects a match and what remains visible after Atlas closes. What can you safely infer from the portrait alone?
2. **Where did the owner return?** Compare [mapDemo](../SwarmItBrowser/desk/desk.js) with how Windows handles the published Atlas. Distinguish moving a live pane from restarting the app. Check which guarantees the [WebView2 test](../QA/PaneSmoke.cs), [two-group test](../QA/groups_checks.cjs) and [user guide](../SwarmItBrowser/README.txt) support.
3. **What got wider?** After [building the demo](../QA/README.md), open `Preview/SwarmIt-Layout.html` and compare it with the PNGs at the same zoom. Find `.thread` in the [shell styles](../SwarmItBrowser/desk/desk.css). Separate pane width from text width in the demo. State what still needs checking in a real chat containing code.
