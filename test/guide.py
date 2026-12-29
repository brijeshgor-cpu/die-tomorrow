# Builds www/guide.html and its images from screenshots.
#   node test/guide-shots.cjs http://localhost:8123/ shots > shots/pins.json && python3 test/guide.py shots
import json,os,sys
from PIL import Image
S=os.path.join(sys.argv[1],''); W=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','www',''); D=W+'guide/'
info=json.load(open(S+'pins.json')); pins=info['pins']; size={}
for n in ['home','pick','save','screen','score','gap','late','rules','results','week','day','night','year']:
    i=Image.open(S+n+'.png').convert('RGB'); i.save(D+n+'.webp',quality=86,method=6); size[n]=(i.width//2,i.height//2)
def img(n,alt,lazy=True): return f'<img src="guide/{n}.webp" width="{size[n][0]}" height="{size[n][1]}" alt="{alt}"{" loading=\"lazy\"" if lazy else ""}>'
def shot(n,alt,cap=''): return f'<figure>{img(n,alt)}{f"<figcaption>{cap}</figcaption>" if cap else ""}</figure>'
keys=[('score','Score','Your total so far.'),('mult','Multiplier','Applies if you complete a card this round.'),('card','Points','What the card pays when every slot is filled.'),('left','Rounds left','When it runs out, the card leaves and you lose the dice on it.'),('dice','Your dice','Gold ones were saved last round. White ones are new.'),('keep','Tomorrow','Room for two dice.'),('waste','Waste','Discards a die for no points.'),('go','Finish','Ends the round. It tells you what’s left to do first.')]
pin=''.join(f'<i style="left:{pins[k][0]}%;top:{pins[k][1]}%">{n}</i>' for n,(k,_,_) in enumerate(keys,1))
leg=''.join(f'<li><b>{t}</b> {d}</li>' for _,t,d in keys)
def slots(*a): return '<span class="g">'+''.join(f'<u>{x[1:]}</u>' if x.startswith('_') else f'<em>{x}</em>' for x in a)+'</span>'
up='<svg viewBox="0 0 10 10"><path d="M2 8L8 2M3.6 2H8v4.4"/></svg>'; dn='<svg viewBox="0 0 10 10"><path d="M2 2l6 6M3.6 8H8V3.6"/></svg>'
sym=[(slots('_A','_B','_A'),'Same letter, same number. Different letters, different numbers.','5 2 5'),
(slots('_4–6','_odd'),'Only those dice fit in that slot.','a 4, 5 or 6, then a 1, 3 or 5'),
(slots('_3·6'),'Either number.','a 3 or a 6'),
(slots('_x','_2x'),'One die is double the other, in either order.','3 6, or 6 3'),
(slots('_',up,'_',dn,'_'),'Each step goes higher or lower. Equal dice don’t count.','2 6 3'),
(slots('_','≤','_'),'The same or higher. A ≥ means the same or lower.','3 3, or 3 4'),
(slots('_','±2','_'),'That far apart, in either order.','3 5, or 5 3'),
(slots('_','+n','_','+n','_'),'Climbs by the same amount each time. With −n it falls.','2 4 6'),
(slots('_≠','_≠'),'No repeats.','1 4'),
(slots('_','_','_','= 10'),'What all the dice must add up to.','1 3 6')]
rows=''.join(f'<tr><td>{a}</td><td>{b}</td><td>{c}</td></tr>' for a,b,c in sym)
charms=''.join(f'<tr><td>{c["name"]}</td><td>{c["text"]}</td><td>{c.get("how") or "Ready from the start"}</td></tr>' for c in info['charms'])
html=f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>How to play Dicety</title>
<meta name="description" content="Learn Dicety in a few minutes, with screenshots.">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#BFE6F5">
<link rel="icon" href="icons/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="icons/icon-180.png">
<link rel="stylesheet" href="css/guide.css">
</head>
<body>
<header>
  <a class="play" href="./">Play</a>
  <div class="wrap intro">
    <div>
      <h1>How to play Dicety</h1>
      <p class="lead">Fill cards with dice to score. Spend your dice today, or save up to two for tomorrow. You have ten rounds.</p>
      <nav aria-label="Contents"><a href="#screen">The screen</a><a href="#play">Play a round</a><a href="#save">Saving</a><a href="#streak">Multiplier</a><a href="#cards">Reading cards</a><a href="#year">The Long Year</a><a href="#tips">Tips</a><a href="#modes">Modes</a></nav>
    </div>
    <img class="icon" src="icons/icon.svg" width="200" height="200" alt="">
  </div>
  <svg class="hills" viewBox="0 0 400 60" preserveAspectRatio="none" aria-hidden="true"><path fill="#A9D88F" d="M0 34C60 0 130 6 190 30S330 48 400 12V61H0z"/><path fill="#8CC873" d="M0 48C70 26 150 60 230 40S350 26 400 40V61H0z"/></svg>
</header>
<main>
<section id="screen" class="s1"><div class="wrap">
  <h2>What’s on the screen</h2>
  <div class="split">
    <figure class="pins"><div>{img('screen','Round 2 of a game, with five cards, five dice, the Tomorrow tray, Waste and the Finish button. Eight numbered markers match the list.',False)}{pin}</div></figure>
    <ol class="legend">{leg}</ol>
  </div>
</div></section>

<section id="play" class="s2"><div class="wrap">
  <h2>Play a round</h2>
  <p class="lead">Here are the first two rounds of an example game.</p>
  <div class="split">
    <div class="say"><h3>Tap a die, then a slot</h3><p>You start with five dice. With the 6 picked up, every slot that can take it gets a dark outline. You can also drag dice.</p><p>Changed your mind? Tap a placed die to take it back, or use Undo.</p></div>
    {shot('pick','The 6 is selected. Slots on Double Up, High Road, Mirror, Valley and Long Climb are outlined.')}
  </div>
  <div class="split flip">
    <div class="say"><h3>Fill every slot to score</h3><p>The 3 and 6 complete Double Up, because 6 is twice 3. That’s 15 points.</p><p>The 2 starts Long Climb. A card can take several rounds, and dice on it stay there.</p><p>The 5 and 4 go to Tomorrow. High Road needs three dice from 4 to 6, so they’ll come in useful.</p></div>
    {shot('save','Double Up holds a 3 and a 6. Long Climb holds a 2. The 5 and 4 are in Tomorrow. The button reads Finish round, plus 15.')}
  </div>
  <div class="split">
    <div class="say"><h3>Finish, and tomorrow comes</h3><p>In round two the saved 5 and 4 are back in gold, and one of the new dice is a 6. Together they complete High Road in its last round.</p><p>One 1 goes to the bottom of Valley. The other is still in hand, so the button offers to save it for you.</p></div>
    {shot('score','High Road holds 5, 4 and 6. Valley holds a 1 in the middle. The button reads Finish, save 1, plus 31.')}
  </div>
</div></section>

<section id="save" class="s3"><div class="wrap">
  <h2>What saving really costs</h2>
  <div class="split">
    <div class="say"><p>You get <b>three new dice</b> every round, whatever you do. Anything you saved comes on top.</p>
    <table class="nums"><thead><tr><th>You save</th><th>Next round you have</th></tr></thead><tbody><tr><td>None</td><td>3 dice</td></tr><tr><td>One</td><td>4 dice</td></tr><tr><td>Two</td><td>5 dice</td></tr></tbody></table>
    <p>In the last round there’s no tomorrow, so play everything.</p></div>
    {shot('gap','Round three. One gold die showing 1, an empty dashed space, then new dice showing 6, 3 and 5.','Only one die was saved, so there’s a gap where a fifth could have been.')}
  </div>
</div></section>

<section id="streak" class="s4"><div class="wrap">
  <h2>Keep the multiplier climbing</h2>
  <p class="lead">Complete at least one card every round and your points grow. Miss a round and it drops back to ×1.</p>
  <ol class="steps"><li><b>×1</b>1st round</li><li><b>×1.25</b>2nd in a row</li><li><b>×1.5</b>3rd in a row</li><li><b>×2</b>4th and after</li></ol>
  <p>In the example, High Road is worth 25 but pays 31, because it came right after Double Up. Two cards finished in the same round both get the multiplier, but count as one step.</p>
</div></section>

<section id="cards" class="s5"><div class="wrap">
  <h2>Reading the cards</h2>
  <div class="split">
    <div class="say"><h3>Tap any card for its rules</h3><p>With no die picked up, tap a card. You’ll see what it wants, a set that scores, a set that just misses, and which of your dice would fit now.</p></div>
    {shot('rules','The rules for Mirror: the first and last dice are the same and the middle one is different. 5 2 5 scores, 5 5 5 misses.')}
  </div>
  <div class="split flip">
    <div class="say"><h3>Watch the countdown</h3><p>The bars under each card show how many rounds it has left. A red outline means this is the last one.</p><p>A faded card marked “Can’t finish” is out of reach with the dice you have. Don’t spend anything on it.</p></div>
    {shot('late','Five cards. Mirror is faded and marked Can’t finish.')}
  </div>
  <h3>What the symbols mean</h3>
  <div class="scroll"><table class="sym"><thead><tr><th>On the card</th><th>Meaning</th><th>Example</th></tr></thead><tbody>{rows}</tbody></table></div>
</div></section>

<section id="year" class="sy"><div class="wrap">
  <h2>The Long Year</h2>
  <p class="lead">Seven days, each with a score to beat. You collect charms that bend the rules, and a new week opens every Monday.</p>
  <div class="split">
    <div class="say"><h3>Beat today to reach tomorrow</h3><p>Monday to Saturday last five rounds. Sunday lasts seven and has the highest target. The numbers in the circles are targets, and they turn gold with your score when you beat them.</p><p>Miss a target and the week ends. You can try it again straight away.</p></div>
    {shot('week','Week 11 on Thursday. Monday to Wednesday are gold with their scores. Below are the target for Thursday, the dice saved last night and three charms.')}
  </div>
  <div class="split flip">
    <div class="say"><h3>Three things change during a day</h3><p><b>Cards grow.</b> Each round a card waits adds 5 points to it.</p><p><b>Dice carry over.</b> What you save in the last round is there the next morning. Only Sunday has no tomorrow.</p><p><b>Fog comes in.</b> One day a week hides how many rounds each card has left.</p></div>
    {shot('day','A day in progress, with the target beside the score and three charms above the cards.')}
  </div>
  <div class="split">
    <div class="say"><h3>Choose a charm each night</h3><p>Beat the target and you’re offered three charms. The one you pick works until the week ends.</p><p>You can hold three. After that, swap one or keep what you have. While you play, tap a charm’s name to see what it does.</p></div>
    {shot('night','Monday’s result with three charms on offer. The first is selected and the button says Take, then its name.')}
  </div>
  <div class="split flip">
    <div class="say"><h3>Play the whole year</h3><p>Weeks match the calendar. Each has its own cards, targets and foggy day, the same for every player.</p><p>Tap The year to replay any week that’s open. The cards and targets stay the same, but you roll new dice. Won weeks turn gold and show your best total.</p></div>
    {shot('year','The year map for 2027. Won weeks are gold with a total, week 11 is outlined, and later weeks are locked.')}
  </div>
  <h3>All twelve charms</h3>
  <p>Six are ready from the start. You earn the rest by playing, and they stay in your collection.</p>
  <div class="scroll"><table class="sym charms"><thead><tr><th>Charm</th><th>What it does</th><th>How to get it</th></tr></thead><tbody>{charms}</tbody></table></div>
</div></section>

<section id="tips" class="s6"><div class="wrap">
  <h2>Tips for a higher score</h2>
  <p class="lead">These come from thousands of simulated Classic games.</p>
  <ul class="tips">
    <li><b>Decide what to save each round.</b> Simulated players who chose each time averaged 481. Always saving two averaged 462, and never saving 357.</li>
    <li><b>Save dice with a job.</b> A die that finishes a card you’ve already started is worth more than a high number.</li>
    <li><b>Start a big card early.</b> Five-dice cards pay about twice as much per die as two-dice cards, but they need time.</li>
    <li><b>Keep an easy card for a bad roll.</b> One small card is enough to keep your multiplier alive.</li>
    <li><b>Let some cards go.</b> Even the best simulated player finishes fewer than half of them.</li>
  </ul>
</div></section>

<section id="modes" class="s7"><div class="wrap">
  <h2>Every way to play</h2>
  <div class="split">
    <dl class="say modes"><dt>Classic</dt><dd>Ten rounds. Beat your best score.</dd><dt>Daily Challenge</dt><dd>The same dice and cards for everyone, new each day.</dd><dt>Rush</dt><dd>No round limit, but the sun is setting. Finished cards buy more time. Relaxed gives you twice as long.</dd><dt>The Long Year</dt><dd>Seven days with targets and charms, and a new week every Monday. <a href="#year">How it works</a></dd><dt>Endless</dt><dd>Start with eight rounds. Completed cards earn more, and each extra round takes a little more to earn.</dd><dt>Practice</dt><dd>Like Classic, with a Hint button. Nothing is recorded.</dd></dl>
    <div class="two">{shot('home','The home screen, with buttons for Classic, Daily Challenge, Rush, the Long Year, Endless and Practice.')}{shot('results','Results of a Classic game: 480 points, with a bar for each round.','The points from every round, at the end.')}</div>
  </div>
  <p class="end"><a class="play big" href="./">Play Dicety</a></p>
</div></section>
</main>
</body>
</html>
'''
open(W+'guide.html','w').write(html)
