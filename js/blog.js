/* ---- ADD A NEW BLOG ARTICLE EACH WEEK HERE ----
 Copy one block, paste it ABOVE the others, and change: slug (short-name-with-dashes, no spaces), date (YYYY-MM-DD),
 title, summary (1-2 lines shown on the list) and body (the article, written in simple HTML: <p>, <h2>, <ul><li>, <img>).
 A post with a future date stays hidden until that day, so you can write several weeks ahead. */
const POSTS=[
{slug:'tips-to-improve-bullet-chess',date:'2026-07-04',title:'Tips To Improve Bullet Chess!!',category:'Training',author:'Coach Shubham',coverTitle:'Bullet Chess Guide',coverSubtitle:'How to play fast and win',
summary:'I have maintained a 2500+ Bullet rating for over a year. Here are the practical habits that helped me think faster, stay calm and win more games.',
body:`<p class="post-author"><a href="https://lichess.org/@/Shubham-Singh" target="_blank" rel="noopener">Shubham-Singh</a> · July 4, 2026 · 114 views</p>
<div class="post-cover"><div class="cover-mark">♜</div><div><span class="cover-kicker">THE CHESS ANYTIME GUIDE</span><strong>BULLET CHESS<br>GUIDE</strong><span class="cover-sub">HOW TO PLAY FAST AND WIN</span></div></div>
<div class="post-tags"><span>English (US)</span><a href="https://lichess.org/blog/topic/Chess" target="_blank" rel="noopener">Chess</a><a href="https://lichess.org/blog/topic/Analysis" target="_blank" rel="noopener">Analysis board</a><a href="https://lichess.org/blog/topic/Strategy" target="_blank" rel="noopener">Strategy</a></div>
<p class="post-lead"><b>I've maintained a 2500+ Bullet rating for over a year, and let me tell you: it's not just about moving fast, it's about thinking faster and staying cool under pressure. Now I'm sharing some key tips that helped me make this leap, so you can increase your bullet rating by winning more games!</b></p>
<h2>1. Your Opening Repertoire Should Be as Bulletproof as a King's Fortress</h2>
<ul><li>Choose <b>closed openings</b> that require less calculation and more pattern recognition. This also keeps the king safe and allows you to premove more.</li><li>Aim for <i>structures you understand deeply</i>, like the London, King's Indian setups, or the Scandinavian (in my case).</li><li>Avoid wild gambits unless you've practised them by heart.</li></ul>
<h3>A game against a Grandmaster</h3>
<p>Here is a game against GM <a href="https://lichess.org/@/Mrjoeyg" target="_blank" rel="noopener">Mrjoeyg</a> (2517), where I used my Scandinavian Defence to win. I was playing as Shubham-Singh (2478). Black won by checkmate with 00:20 remaining on my clock.</p>
<div class="game-embed"><iframe src="https://lichess.org/embed/game/XN40BMpc?theme=auto&amp;bg=auto" title="Shubham-Singh vs Mrjoeyg on Lichess" allowtransparency="true" frameborder="0"></iframe></div>
<p class="meta">View the <a href="https://lichess.org/game/XN40BMpc" target="_blank" rel="noopener">full game on Lichess</a>.</p>
<h2>2. Pre-Moves Are Real Hacks</h2>
<ul><li>Practise <b>accurate premoving</b>, especially in endgames, familiar opening moves and recaptures.</li><li>But <i>don't premove blindly</i>, or you'll hang your queen or blunder your rook faster than Fool's Mate.</li></ul>
<h2>3. Time Management &gt; Piece Management</h2>
<ul><li>Never use more than <b>1 second per move</b> unless the position demands it. Remember, any safe good move is better than the best move if the latter burns too much time.</li><li>Develop an internal <i>position complexity meter</i>: spend a little extra time on tricky moves.</li><li>When your opponent is low on time, speed up! Pressure checkmates brains!</li></ul>
<h2>4. Endgames</h2>
<ul><li>Master <b>simple king and pawn endgames</b>. Many games come down to promoting that one extra pawn. Check out <a href="https://www.youtube.com/@chessanytime" target="_blank" rel="noopener">Chess AnyTime on YouTube</a> for basic endgame lessons.</li><li>Learn <i>flagging tricks</i>, triangulation and fortress-building with just seconds left.</li><li>In time scrambles, if your position is losing, <b>create chaos</b>: push pawns, threaten checks and sacrifice pieces if it causes hesitation.</li><li>Keep giving checks in the last moments. It is difficult to find a way out of random checks under time pressure.</li><li><i>“In bullet, bishops may cut long diagonals but in time scrambles, it's pawns that checkmate the clock!”</i></li></ul>
<h2>5. Other Requirements</h2>
<ul><li>A good internet connection is essential. A ping below <b>200 ms</b> is best.</li><li>Use a <b>gaming mouse</b> or a touchscreen if it helps you move faster.</li><li>Customise your board settings: high-contrast pieces, a large board and premove animations off. I prefer a customised dark Lichess background to keep my focus on the board.</li><li><b>Autopromote to queen</b> should be on. If you want to underpromote, hold CTRL while promoting.</li></ul>
<h2>6. Keep Calm in Chaos: Be the King Even When the Board Is Burning</h2>
<ul><li>Bullet is psychological warfare. <i>Stay cool when you blunder</i>; everyone does!</li><li>Play for tricks when you're down material. Swindles are part of the game.</li></ul>
<h2>7. Berserk Smartly (For Tournaments Only)</h2>
<ul><li>Berserking helps your climb only if you win <b>60–70% of the time</b>. Berserk against weaker opponents!</li><li>Avoid berserking strong opponents unless they are much stronger. They are likely to berserk back, neutralising your time risk. That's how I secured <b>Rank 30 in the Lichess Spring Marathon 2025</b> (<a href="https://lichess.org/tournament/spring25" target="_blank" rel="noopener">tournament page</a>).</li><li>In general, you can berserk in 2+1 and 2+0, but not 1+0.</li></ul>
<h2>8. Study Your Games</h2>
<ul><li>Use <b>Lichess or Chess.com analysis</b> to find common mistakes.</li><li>Focus on pattern blunders, repeated tactical oversights and consistent time mismanagement.</li><li>Practise common tactical puzzles at <a href="https://blitztactics.com" target="_blank" rel="noopener">Blitz Tactics</a>.</li><li>Practise common mating patterns.</li></ul>
<h2>9. Stalemates: Don't Let Winning Positions Die a Quiet Death</h2>
<ul><li>In bullet, <b>stalemates are silent assassins</b>. You might be up a queen and two rooks, but one careless move and it's ½–½ instead of GG.</li><li>Learn to recognise basic stalemate patterns, especially when your opponent has only their king left.</li><li>When low on time, push for mate efficiently. Don't waste moves chasing a king into a corner if it means you'll box yourself into a draw.</li><li><b>Don't resign</b> if there is any possibility of stalemate, flagging or counterplay!</li></ul>
<h2>10. Psychology: Believe You're the Bullet Boss</h2>
<ul><li>Visualise yourself reaching your aim. Believe it's just <b>a matter of time</b>.</li><li>Trash-talk the clock in your head: <i>“You're not faster than me; you're just a ticking spectator.”</i></li><li><i>“If you think like a king and move like a rook, nothing can stop your promotion!”</i></li></ul>
<hr>
<p class="post-question"><b>What's your current bullet rating?</b> Drop your biggest struggle below. I'll reply with one specific tip to help you improve. Let's climb together!</p>`}
];
const fmt=d=>new Date(d+'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric'});
const livePosts=()=>{const t=localDate();return POSTS.filter(x=>x.date<=t).sort((a,b)=>b.date.localeCompare(a.date))};
function readingTime(post){const tmp=document.createElement('div');tmp.innerHTML=post.body||'';return Math.max(1,Math.ceil(tmp.textContent.trim().split(/\s+/).filter(Boolean).length/200))+' min read';}
function renderBlog(){
 document.title='Chess Articles | Chess AnyTime';
 const list=$('#bl'),posts=livePosts(),tools=$('#ca-journal-tools'),search=$('#ca-journal-search'),category=$('#ca-journal-category');
 const categories=[...new Set(posts.map(p=>p.category||'Chess'))].sort();
 for(const value of categories){const opt=document.createElement('option');opt.value=value;opt.textContent=value;category.append(opt);}
 tools.hidden=posts.length<2;
 function paint(){list.replaceChildren();const q=search.value.trim().toLowerCase(),chosen=category.value;
 const matches=posts.filter(p=>(!chosen||(p.category||'Chess')===chosen)&&(!q||[p.title,p.summary,p.category].filter(Boolean).join(' ').toLowerCase().includes(q)));
 if(!matches.length){const msg=document.createElement('p');msg.className='ca-journal-empty';msg.textContent=posts.length?'No articles match your search.':'No articles available.';list.append(msg);return;}
 for(const post of matches){const a=document.createElement('a');a.className='card pc2 ca-journal-card'+(!q&&!chosen&&post===matches[0]?' ca-journal-feature':'');a.href='article.html?slug='+encodeURIComponent(post.slug);
 let cover;if(post.thumbnail){cover=document.createElement('img');cover.className='blog-thumb';cover.src=post.thumbnail;cover.alt=post.thumbnailAlt||'';cover.loading='lazy';cover.decoding='async';}else{cover=document.createElement('div');cover.className='blog-thumb-fallback';const label=document.createElement('small');label.textContent='CHESS ANYTIME · '+(post.category||'CHESS').toUpperCase();const title=document.createElement('strong');title.textContent=post.coverTitle||post.title;const sub=document.createElement('span');sub.textContent=post.coverSubtitle||'Read the article';cover.append(label,title,sub);}
 const content=document.createElement('div');content.className='ca-journal-card-copy';const meta=document.createElement('div');meta.className='ca-journal-meta';meta.textContent=(post.category||'Chess')+' · '+fmt(post.date)+' · '+readingTime(post);
 const h=document.createElement('h3');h.textContent=post.title;const summary=document.createElement('p');summary.textContent=post.summary||'';const more=document.createElement('span');more.className='ca-journal-read';more.textContent='Read article →';content.append(meta,h,summary,more);a.append(cover,content);list.append(a);}
 }
 search.addEventListener('input',paint);category.addEventListener('change',paint);paint();
}
function renderPost(slug){
 const x=livePosts().find(y=>y.slug===slug);if(!x){document.title='Article not found | Chess AnyTime';$('#pt').textContent='Article not found';$('#pb').textContent='This article is unavailable. Use the All articles link to return to the blog.';return;}
 document.title=x.title+' | Chess AnyTime';$('#pt').textContent=x.title;$('#pd').textContent=fmt(x.date)+' · By '+(x.author||'Chess AnyTime')+' · '+readingTime(x);$('#pb').innerHTML=x.body;
 const share=$('#ca-article-share'),actions=$('#ca-article-actions');if(share&&actions){const publicUrl='https://chessanytime.in/article.html?slug='+encodeURIComponent(x.slug);share.href='https://wa.me/?text='+encodeURIComponent(x.title+'\n'+publicUrl);actions.hidden=false;}
}

