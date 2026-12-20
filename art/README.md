# Portrait desk

The shipped deck has 50 slots and 46 static illustrations. In the
[`NOBLES` list](../shared/cards.js), 37 cards name public figures. This includes
Larry Fink in the second lieutenant slot. The Chief of Staff, five copies of
Private Security and the seven People cards stay anonymous. Only the security
detail shares art.

Each image pairs a bust with one prop. Court costumes carry the joke. The
People use a matte newsprint treatment with no gold. These are fictional
editorial portraits. No photographs, third-party character designs, game scans
or corporate marks were used as inputs. The real-name roster and these generated likenesses have **not**
had a legal review or a human caricaturist pass. See [the art direction](../direction-art.md)
sections 4, 6 and 7.

## Cover and type

The cover uses the same WebPs as the deck. The
[Paris skyline](../public/paris.webp) is a separate decorative engraving
generated with OpenAI image generation. The brief called for French
Revolution rooftops in black ink, a dome on the left, cathedral towers
on the right and open space above the buildings. The 2172 × 724 WebP
uses quality 88 with metadata stripped. The emblem, ribbon, rays, card
backs and controls use local SVGs.

The browser loads the Latin variable weights of
[Fraunces](https://fontsource.org/fonts/fraunces) from Fontsource 5.3.2
and [DM Sans](https://fontsource.org/fonts/dm-sans) from Fontsource 5.3.1.
The font files and their SIL Open Font Licenses live in
[public/fonts](../public/fonts/). All artwork and type are served locally.

## Replace one portrait

1. Look up the bare card ID in [the client map](../shared/portraits.js).
   `node art/brief.js regent` prints the original prompt to stdout and the
   name of the style reference to stderr. `guard2` through `guard5` resolve to
   the same brief as `guard`.
2. [The source ledger](./portraits.json) stores the common composition,
   palettes, individual costume and prop briefs, generator output IDs and
   SHA-256 digests of both PNG inputs to the encoder and published WebPs.
   The original `king` illustration establishes the print treatment. The
   later illustrations use it for style and framing only. The working PNGs
   live outside Git. When an original is unavailable, use the tracked
   `public/portraits/king.webp` as the visual guide. Generation is stochastic.
3. Review the replacement at 60 pixels and in the inspect dialog. Check the
   face, silhouette, prop and frame for clipping, unintended lettering,
   brand marks or unsupported claims. Keep the generic slots fictional.
   Package the approved square PNG as a static WebP. This example uses
   ImageMagick 7.1.2-18 and writes one file from the repository root.

   ```sh
   id=regent
   png=/path/to/new-portrait.png
   magick "$png" -resize '512x512>' -strip -quality 88 -define webp:method=6 "public/portraits/$id.webp"
   sha256sum "$png" "public/portraits/$id.webp"
   ```

4. Update the prompt, source filename and both digests for that picture in
   `art/portraits.json`. Adjust the corresponding alt text in
   `shared/portraits.js`. If changing the identity, update the roster and
   related copy too. Preserve the bare ID and the scoring rules. Run
   `npm test` and inspect the card in a desktop and a narrow touch browser.
   Only the WebPs and the small client map are served. The prompt ledger
   and the command above have no browser or server dependencies.

## Likenesses

Select a thumbnail to inspect its full-size WebP. The code below the name is the card ID for the prompt command.

<table>
<tr>
<td align="center"><a href="../public/portraits/king.webp"><img src="../public/portraits/king.webp" width="60" height="60" alt="Elon Musk in an ermine launch jacket beside a gold rocket."></a><br>Elon Musk<br><code>king</code></td>
<td align="center"><a href="../public/portraits/marie.webp"><img src="../public/portraits/marie.webp" width="60" height="60" alt="Jeff Bezos in a court collar of folded paper beside a gift-wrapped parcel."></a><br>Jeff Bezos<br><code>marie</code></td>
<td align="center"><a href="../public/portraits/regent.webp"><img src="../public/portraits/regent.webp" width="60" height="60" alt="Mark Zuckerberg in a T-shirt and court mantle beside a VR headset."></a><br>Mark Zuckerberg<br><code>regent</code></td>
<td align="center"><a href="../public/portraits/robespierre.webp"><img src="../public/portraits/robespierre.webp" width="60" height="60" alt="Sam Altman in a circuit-embroidered collar beside a gold robot head."></a><br>Sam Altman<br><code>robespierre</code></td>
<td align="center"><a href="../public/portraits/duke.webp"><img src="../public/portraits/duke.webp" width="60" height="60" alt="Larry Ellison in a braided sailing jacket beside a racing yacht."></a><br>Larry Ellison<br><code>duke</code></td>
</tr>
<tr>
<td align="center"><a href="../public/portraits/baron.webp"><img src="../public/portraits/baron.webp" width="60" height="60" alt="Bill Gates in a sweater and ermine beside an open palace window."></a><br>Bill Gates<br><code>baron</code></td>
<td align="center"><a href="../public/portraits/count.webp"><img src="../public/portraits/count.webp" width="60" height="60" alt="Larry Page in violet brocade beside a magnifying glass tilted right."></a><br>Larry Page<br><code>count</code></td>
<td align="center"><a href="../public/portraits/countess.webp"><img src="../public/portraits/countess.webp" width="60" height="60" alt="Sergey Brin in violet brocade beside a magnifying glass tilted left."></a><br>Sergey Brin<br><code>countess</code></td>
<td align="center"><a href="../public/portraits/lord.webp"><img src="../public/portraits/lord.webp" width="60" height="60" alt="Jensen Huang in a leather coronation robe beside a gold-pinned chip."></a><br>Jensen Huang<br><code>lord</code></td>
<td align="center"><a href="../public/portraits/lady.webp"><img src="../public/portraits/lady.webp" width="60" height="60" alt="Sheryl Sandberg leaning forward in a court sash beside a rising arrow."></a><br>Sheryl Sandberg<br><code>lady</code></td>
</tr>
<tr>
<td align="center"><a href="../public/portraits/fast.webp"><img src="../public/portraits/fast.webp" width="60" height="60" alt="Peter Thiel in a windswept cape beside a tiny palm island."></a><br>Peter Thiel<br><code>fast</code></td>
<td align="center"><a href="../public/portraits/waiting.webp"><img src="../public/portraits/waiting.webp" width="60" height="60" alt="Sundar Pichai in a zip jacket and velvet sash beside a briefcase."></a><br>Sundar Pichai<br><code>waiting</code></td>
<td align="center"><a href="../public/portraits/cartographer.webp"><img src="../public/portraits/cartographer.webp" width="60" height="60" alt="Jack Dorsey in a cartographer’s cape beside a pocket compass."></a><br>Jack Dorsey<br><code>cartographer</code></td>
<td align="center"><a href="../public/portraits/coiffeur.webp"><img src="../public/portraits/coiffeur.webp" width="60" height="60" alt="Adam Neumann in a velvet coat beside a pair of gold-handled shears."></a><br>Adam Neumann<br><code>coiffeur</code></td>
<td align="center"><a href="../public/portraits/cardinal.webp"><img src="../public/portraits/cardinal.webp" width="60" height="60" alt="Rupert Murdoch in a high velvet collar beside a satellite dish."></a><br>Rupert Murdoch<br><code>cardinal</code></td>
</tr>
<tr>
<td align="center"><a href="../public/portraits/archbishop.webp"><img src="../public/portraits/archbishop.webp" width="60" height="60" alt="Joe Rogan in a blue mantle leaning in beside a studio microphone."></a><br>Joe Rogan<br><code>archbishop</code></td>
<td align="center"><a href="../public/portraits/badnun.webp"><img src="../public/portraits/badnun.webp" width="60" height="60" alt="Kim Kardashian in a satin court cape beside a studio ring light."></a><br>Kim Kardashian<br><code>badnun</code></td>
<td align="center"><a href="../public/portraits/bishop.webp"><img src="../public/portraits/bishop.webp" width="60" height="60" alt="Tucker Carlson in an oversized bow tie beside a vintage television."></a><br>Tucker Carlson<br><code>bishop</code></td>
<td align="center"><a href="../public/portraits/heretic.webp"><img src="../public/portraits/heretic.webp" width="60" height="60" alt="Logan Paul in a satin boxing robe beside a gold sports bottle."></a><br>Logan Paul<br><code>heretic</code></td>
<td align="center"><a href="../public/portraits/priest.webp"><img src="../public/portraits/priest.webp" width="60" height="60" alt="Joel Osteen in a blue suit and cape beside a tiny auditorium."></a><br>Joel Osteen<br><code>priest</code></td>
</tr>
<tr>
<td align="center"><a href="../public/portraits/priest2.webp"><img src="../public/portraits/priest2.webp" width="60" height="60" alt="Tony Robbins in a stage coat beside a stylized golden flame."></a><br>Tony Robbins<br><code>priest2</code></td>
<td align="center"><a href="../public/portraits/governor.webp"><img src="../public/portraits/governor.webp" width="60" height="60" alt="Greg Abbott in a ceremonial sash beside a cream cowboy hat."></a><br>Greg Abbott<br><code>governor</code></td>
<td align="center"><a href="../public/portraits/mayor.webp"><img src="../public/portraits/mayor.webp" width="60" height="60" alt="Eric Adams in a green ribbon beside a golden skyscraper."></a><br>Eric Adams<br><code>mayor</code></td>
<td align="center"><a href="../public/portraits/councilman.webp"><img src="../public/portraits/councilman.webp" width="60" height="60" alt="Joe Manchin in pinstripes beside a ballot box."></a><br>Joe Manchin<br><code>councilman</code></td>
<td align="center"><a href="../public/portraits/judge.webp"><img src="../public/portraits/judge.webp" width="60" height="60" alt="Clarence Thomas in a green-lined judicial robe beside balanced scales."></a><br>Clarence Thomas<br><code>judge</code></td>
</tr>
<tr>
<td align="center"><a href="../public/portraits/judge2.webp"><img src="../public/portraits/judge2.webp" width="60" height="60" alt="Samuel Alito in a judicial robe beside a gilded gavel."></a><br>Samuel Alito<br><code>judge2</code></td>
<td align="center"><a href="../public/portraits/tax.webp"><img src="../public/portraits/tax.webp" width="60" height="60" alt="Grover Norquist in an emerald cravat beside a sealed scroll."></a><br>Grover Norquist<br><code>tax</code></td>
<td align="center"><a href="../public/portraits/landlord.webp"><img src="../public/portraits/landlord.webp" width="60" height="60" alt="Stephen Ross in a gilded coat beside a giant skeleton key."></a><br>Stephen Ross<br><code>landlord</code></td>
<td align="center"><a href="../public/portraits/rival.webp"><img src="../public/portraits/rival.webp" width="60" height="60" alt="Ron DeSantis in a high-collared vest beside a rival podium."></a><br>Ron DeSantis<br><code>rival</code></td>
<td align="center"><a href="../public/portraits/sheriff.webp"><img src="../public/portraits/sheriff.webp" width="60" height="60" alt="Joe Arpaio in a braided uniform beside a gold sheriff’s star."></a><br>Joe Arpaio<br><code>sheriff</code></td>
</tr>
<tr>
<td align="center"><a href="../public/portraits/sheriff2.webp"><img src="../public/portraits/sheriff2.webp" width="60" height="60" alt="David Clarke in a cowboy hat beside a gold sheriff’s star."></a><br>David Clarke<br><code>sheriff2</code></td>
<td align="center"><a href="../public/portraits/spy.webp"><img src="../public/portraits/spy.webp" width="60" height="60" alt="Erik Prince in a high-collared field jacket beside binoculars."></a><br>Erik Prince<br><code>spy</code></td>
<td align="center"><a href="../public/portraits/general.webp"><img src="../public/portraits/general.webp" width="60" height="60" alt="Jamie Dimon in pinstripes and epaulettes beside a columned bank."></a><br>Jamie Dimon<br><code>general</code></td>
<td align="center"><a href="../public/portraits/colonel.webp"><img src="../public/portraits/colonel.webp" width="60" height="60" alt="Stephen Schwarzman in a scarlet-trimmed suit beside a money bag."></a><br>Stephen Schwarzman<br><code>colonel</code></td>
<td align="center"><a href="../public/portraits/captain.webp"><img src="../public/portraits/captain.webp" width="60" height="60" alt="Ken Griffin in a captain’s sash beside a golden tower."></a><br>Ken Griffin<br><code>captain</code></td>
</tr>
<tr>
<td align="center"><a href="../public/portraits/lieutenant.webp"><img src="../public/portraits/lieutenant.webp" width="60" height="60" alt="David Solomon in a braided red jacket beside DJ headphones."></a><br>David Solomon<br><code>lieutenant</code></td>
<td align="center"><a href="../public/portraits/lieutenant2.webp"><img src="../public/portraits/lieutenant2.webp" width="60" height="60" alt="Larry Fink in a scarlet cape beside a rising bar chart."></a><br>Larry Fink<br><code>lieutenant2</code></td>
</tr>
</table>

## Anonymous roles

<table>
<tr>
<td align="center"><a href="../public/portraits/pissboy.webp"><img src="../public/portraits/pissboy.webp" width="60" height="60" alt="A court aide in a violet tailcoat beside a blank calendar."></a><br>Chief of Staff<br><code>pissboy</code></td>
<td align="center"><a href="../public/portraits/guard.webp"><img src="../public/portraits/guard.webp" width="60" height="60" alt="A security officer in sunglasses beside a padlock."></a><br>Private Security<br><code>guard ×5</code></td>
<td align="center"><a href="../public/portraits/tragic.webp"><img src="../public/portraits/tragic.webp" width="60" height="60" alt="An office worker in glasses beside a megaphone."></a><br>The Whistleblower<br><code>tragic</code></td>
<td align="center"><a href="../public/portraits/hero.webp"><img src="../public/portraits/hero.webp" width="60" height="60" alt="A nurse in scrubs beside a stethoscope."></a><br>The Striking Nurse<br><code>hero</code></td>
<td align="center"><a href="../public/portraits/clown.webp"><img src="../public/portraits/clown.webp" width="60" height="60" alt="A performer in a bear hood beside a balloon."></a><br>The Laid-Off Mascot<br><code>clown</code></td>
</tr>
<tr>
<td align="center"><a href="../public/portraits/innocent.webp"><img src="../public/portraits/innocent.webp" width="60" height="60" alt="A tenant in a knit cap beside a small house."></a><br>The Evicted Tenant<br><code>innocent</code></td>
<td align="center"><a href="../public/portraits/martyr.webp"><img src="../public/portraits/martyr.webp" width="60" height="60" alt="A helmeted courier beside a bicycle."></a><br>The Gig Courier<br><code>martyr</code></td>
<td align="center"><a href="../public/portraits/martyr2.webp"><img src="../public/portraits/martyr2.webp" width="60" height="60" alt="A warehouse worker in a cap and vest beside a taped box."></a><br>The Warehouse Picker<br><code>martyr2</code></td>
<td align="center"><a href="../public/portraits/martyr3.webp"><img src="../public/portraits/martyr3.webp" width="60" height="60" alt="A teacher in reading glasses beside an apple."></a><br>The Burned-Out Teacher<br><code>martyr3</code></td>
</tr>
</table>
