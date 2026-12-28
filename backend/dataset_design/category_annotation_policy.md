# Category annotation policy

This policy is the labeling manual for the eight categories already seeded in `app/scripts/seed_data.py`. It does not rename them, merge them, or add a ninth database category.

Department text is routing context. When a department sentence and a category sentence disagree, the **category description** decides the label. The department called Public Safety & Civic Enforcement mentions encroachments; the category Public Safety does not. Encroachment is therefore not automatically Public Safety.

## The eight definitions, copied from the seed

| Name | Slug | Category description | Default department | SLA hours |
| --- | --- | --- | --- | --- |
| Roads | `roads` | Potholes, broken roads, damaged footpaths, and road maintenance. | Public Works & Roads (PWD) | 72 |
| Garbage | `garbage` | Uncollected trash, overflowing bins, and illegal waste dumping. | Solid Waste Management (SWM) | 24 |
| Water | `water` | Water supply disruption, leaking pipes, and contaminated water. | Water Supply (WSD) | 36 |
| Sewerage | `sewerage` | Overflowing manholes, blocked drains, and sewage leaks. | Sewerage & Sanitation (SAN) | 36 |
| Streetlights | `streetlights` | Non-functional, flickering, or damaged streetlights. | Street Lighting & Illumination (STL) | 48 |
| Electricity | `electricity` | Exposed cables, sparking poles, and neighborhood power faults. | Electricity & Power Liaison (ELC) | 24 |
| Public Safety | `public-safety` | Unsafe structures, open hazards, and urgent civic safety issues. | Public Safety & Civic Enforcement (PSF) | 12 |
| Other | `other` | General civic complaints requiring manual triage. | General Citizen Facilitation (GEN) | 72 |

“Urgent” changes priority and SLA inside the product. It does not by itself move a complaint from Electricity or Sewerage into Public Safety.

## Decision order

Apply these steps in order. Stop at the first step that decides the row.

1. **Not a complaint.** Thanks, greetings, advertisements, a private dispute with a neighbor that asks for no civic action, or text with no request. `review_status = rejected`. No category.
2. **Emergency or a police-only matter with no municipal asset.** A crime in progress, a request for a police patrol against snatching, harassment at a school gate, aerial firing, or one-wheeling. `review_status = out_of_scope`. Do not put these in Public Safety and do not hide them in Other. The seed’s Public Safety category is unsafe structures, open hazards, and urgent civic safety issues. PCP Manual 3.0 keeps Law & Order as a separate branch from Municipal Services. The current 160-row pilot labeled several of these as Public Safety; that labeling is not adopted.
3. **One failed asset, one requested repair.** Label that asset’s category even if the citizen also mentions a consequence (smell, mosquitoes, fear of theft, a child who cannot sleep, a burnt fridge).
4. **Two assets, one of them is only the cause or the result.** Label the asset the citizen asks the city to fix. A gas company dug the road and never restored it: the request is road repair, so Roads. Garbage set on fire, and the request is to clear the heap: Garbage.
5. **Two assets, both are the request.** `review_status = ambiguous`. Leave `category` equal to the writer’s best single label, fill `review_reason` with both labels, and keep the row out of supervised train, validation, and test.
6. **Too little text.** “Light kharab hai” with no cue whether it is a streetlight, a house, or a feeder. `ambiguous` if a second reading is plausible. Do not guess from the batch’s quota.

Hashemi (2022) found that 311 models fail on short descriptions, mislabeled source categories, and border cases, and that the class Other absorbs the worst of this. Our Other class is only for civic complaints that need a person. It is not a bin for leftovers we did not bother to read.

## Global language rules for the label

The label does not depend on language. The same situation in English, Urdu, Roman Urdu, or code-mixed text gets the same category.

Borrowed English nouns do not change the label and do not by themselves make the language code `mixed`. In Pakistani civic text, *street light, transformer, manhole, footpath, supply, tanker, meter, phase, gutter* are ordinary loanwords inside an Urdu sentence.

`language = mixed` only when the complaint switches between an English clause and an Urdu or Roman Urdu clause, or when both scripts appear. “Transformer trip ho gaya, poori gali band hai” stays `roman_ur`. “The transformer tripped. Poori gali band hai.” is `mixed`.

## Category rules

### Roads

Include potholes, broken or peeled asphalt, sunken paving, gravel left after a cut, damaged footpath slabs, broken or illegal speed breakers that are part of the road, and a road left open after utility work when the citizen wants the surface restored.

Exclude a missing sewer cover (Sewerage, unless the only fact is an immediate fall and the object is not a sewer asset), a heap of household trash on an otherwise intact road (Garbage), and a shop occupying the footpath (Other, unless the footpath surface itself is broken).

### Garbage

Include a missed collection round, overflowing drums or skips, waste thrown on an empty plot or road corner, market waste left overnight, and construction debris dumped as waste.

Exclude sewage solids coming out of a drain (Sewerage), mud from a broken water main (Water), and leaves or branches that are a tree-cutting request with no waste heap (Other).

### Water

Include no supply, short supply hours, low pressure of drinking water, a burst or leaking **clean-water** line, muddy or foul **tap** water, and a municipal tubewell or supply motor that has stopped.

The seed’s phrase “leaking pipes” is read with the rest of the Water sentence: supply disruption and contaminated water. A leaking sewer is not Water.

Exclude gutter water, sewage backflow, and rainwater standing because a drain is blocked.

### Sewerage

Include blocked gutters and nalis, overflowing or surcharging manholes, sewage entering a house or shop, a broken or missing manhole cover on a sewer, desilting of a drain or nullah, and rainwater that cannot leave because the drain is choked.

A missing cover is a sewer asset in this seed (“overflowing manholes”). It stays Sewerage when the object is a sewer manhole, even if the citizen stresses the fall risk. Move it to ambiguous only when the text does not say whether the hole is a sewer, a utility trench, or a road collapse.

### Streetlights

Include a public lamp that is off, flickering, on in the daytime, newly installed and already dead, or physically damaged, including a lamp head hanging from its own supply wire when the citizen asks for the lamp to be refixed.

Exclude a distribution pole, a feeder, a house meter, and a live conductor lying in the street. Those are Electricity. Fear of crime because the street is dark does not change Streetlights into Public Safety.

### Electricity

Include neighborhood outage, unscheduled load shedding described as a fault rather than as a policy question, low or fluctuating voltage, a tripped phase, a sparking or burnt transformer, a leaning **power** pole, and exposed or low distribution wires.

Exclude a street lamp (Streetlights) and a pure bill-amount dispute. The seed does not mention billing. A bill that is only “too high” with no faulty equipment is Other. A blank or running meter **and** a bill argument is ambiguous.

A live wire is Electricity even when the citizen asks for the road to be closed. Closing the road is the safety response; the failed asset is the power network. The pilot’s later policy file already pointed these rows at Electricity. This policy confirms that reading.

### Public Safety

Include a wall or structure about to fall onto a public way, an unbarricaded excavation that is not a sewer manhole, a suspected gas leak (smell, hissing, explosion risk), stray dogs that bite or chase people, and chemical drums stored so that they can explode or spill onto a public path.

Exclude power-network hazards (Electricity), sewer covers (Sewerage), routine low gas pressure for cooking (Other), cattle or dogs that are only a nuisance with no attack and no blocking of a public way (ambiguous; do not force), and police matters listed in step 2.

### Other

Include civic problems that this backend has no named service for, and that a human should triage: park equipment and grass, marriage-hall or loudspeaker noise, a tree entering a house, a bus that stopped using a route, a birth certificate stuck at the union council, shop boards blocking a footpath without a broken surface, mosquito spraying when no drain or garbage cause is stated, and low cooking-gas pressure with no leak.

Exclude text that clearly belongs to the seven named services. Do not use Other to finish a quota. Hashemi’s error analysis is a warning: models dump uncertain cases into Other, and source systems do the same.

## Confusable pairs

| Pair | Distinguishing question | If still both |
| --- | --- | --- |
| Water vs Sewerage | Is the water the supply the household drinks or stores, or is it wastewater? “Ganda pani” from a tap is Water. “Ganda pani” from a gutter is Sewerage. | ambiguous |
| Roads vs Sewerage | Is the hole a broken road surface or a sewer opening? “Khadde” after rain on asphalt is Roads. A round opening where a cover should be is Sewerage. | ambiguous |
| Roads vs Garbage | Is the complaint the pavement, or the waste sitting on it? | ambiguous |
| Roads vs Other | Broken slabs are Roads. Stalls standing on an intact footpath are Other. | ambiguous |
| Streetlights vs Electricity | Is the failed object a lamp, or a distribution asset that feeds houses? | ambiguous |
| Electricity vs Public Safety | A sparking transformer or a live conductor is Electricity. A collapsing wall or a gas leak is Public Safety. | Do not double-label. |
| Electricity vs Other | Outage, voltage, exposed plant are Electricity. A bill with a normal supply is Other. | ambiguous if both the meter and the bill are in dispute |
| Garbage vs Public Safety | Waste to be collected is Garbage. Smoke is not enough to move it if the request is cleanup. A factory releasing fumes, with no heap to collect, is Other or, if the text describes an acute danger, Public Safety. | ambiguous |
| Garbage vs Sewerage | Mosquitoes follow the stated cause. No stated cause, and the request is spraying: Other. | ambiguous |
| Public Safety vs out of scope | A structure, an open hole that is not a sewer, a gas leak, or attacking animals can be Public Safety. A request for police against crime cannot. | out_of_scope, not ambiguous |
| Sewerage vs Public Safety | Manhole cover: Sewerage. Unmarked construction trench: Public Safety. | ambiguous only if the hole’s type is unclear |
| Other vs a named service | If any named-service rule above matches, do not use Other. | — |

## How to write `review_reason`

One sentence, naming the rule. Examples of the form, not of new complaints:

- `ACCEPT. Clean-water supply failure. Water.`
- `ACCEPT. Missed collection. Garbage.`
- `AMBIGUOUS. Blank meter and estimated bill. Electricity or Other.`
- `OUT OF SCOPE. Request is for a police patrol against street crime. Not Public Safety under the seed description.`
- `REJECT. No civic request.`

Do not write `CLEAR` as if a human had signed the row. The existing file `review_clear_141.csv` uses `CLEAR` while `human_decision` is empty. That word is retired.

## Adjudication

Two annotators label independently. They may see the scenario card. They may not see the other annotator’s label.

- Same category and both would accept: `review_status = accepted`.
- Same category but either person marks the text as thin or border-line: `ambiguous`.
- Different categories: a third person applies this policy. If the third person cannot choose with a rule above, `ambiguous`.
- `human_decision` stores the final status and category: `accepted:Water`, `ambiguous:Water|Sewerage`, `out_of_scope`, or `rejected`.

Agreement is reported as Cohen’s kappa on the eight-way label, computed only on rows where both annotators assigned a category. Out-of-scope and rejected rows are reported separately. A target of kappa at least 0.75 on a 200-row calibration set is the gate before scaling to 4,000. If kappa is lower, fix the rules that caused the disagreements. Do not “fix” them by deleting every hard case.

## What annotators must not do

- Do not translate a US 311 description into Urdu and keep `record_origin = real_public`.
- Do not copy a sentence from a paper, a news story, or the PCP manual and mark it real.
- Do not force a row into a category because that category is short of 500.
- Do not use a New York, San Diego, or Louisville coordinate, street, or ZIP as if it were a Pakistani place. Those fields are not imported at all.
- Do not normalize Roman spelling before labeling. The labeler reads the raw spelling. Any normalized copy is a later experiment, stored apart from `complaint_text`.
