# Audit of the 160-row pilot

Audit date: 17 December 2026.
Files read, all from the author’s Downloads folder:

| File | Rows | Role in this audit |
| --- | --- | --- |
| `unified_pilot_160_policy_v1.csv` | 160 | Primary file. Same texts as `unified_pilot_160.csv`, with the later ambiguity notes. |
| `unified_pilot_160.csv` | 160 | Earlier review notes. Differs on 19 rows, listed below. |
| `pilot_B00.csv` | 80 | Batch B00, no review columns. |
| `pilot_B00_audit.csv` | 80 | B00 plus a first-pass review. |
| `pcp_pilot_v1_review.csv` | 80 | Batch V1. The filename says PCP. The rows do not come from the Pakistan Citizen Portal. |
| `review_clear_141.csv` | 141 | The rows whose draft reason begins with CLEAR. `human_decision` is empty on every row. |

No backend code and no database were changed.

## What the 160 rows are

Every row in both unified files has `record_origin = synthetic` and `review_status = pending`. `human_decision` is blank on all 160. There is no real complaint in this pilot, and nobody has signed a label.

The 160 texts are unique as strings. B00 and V1 do not share a single identical string. That is not the same as being 160 different incidents. V1 repeats B00 situations in more formal wording and, inside V1, repeats them again in English, Urdu, and Roman Urdu.

Lengths: minimum 33 characters, maximum 215, mean about 91 characters. Word count: minimum 8, maximum 39, mean 17.6. This is a short-SMS collection. It has no long complaint. A model trained only on it will not have seen a four-sentence report.

Languages in the unified files: English 59, Roman Urdu 51, Urdu 50. V1’s original language code `ur-Latn` was renamed to `roman_ur` in the unified `language` column, while `original_language` still says `ur-Latn` on 24 rows. One code, `roman_ur`, should be used from here on. `ur-Latn` is the same register.

Place and utility names: the 160 texts contain no Lahore, Karachi, Islamabad, Rawalpindi, or other city name, and no WASA, LWMC, LESCO, K-Electric, SNGPL, or CDA. `gali` occurs 13 times, `chowk` twice, `mohalla` once, `nullah` once. The language is generically Pakistani. It is not grounded in a city’s institutions. That is acceptable for a synthetic pilot and insufficient as the finished corpus.

`scenario_group` is empty on 102 of 160 rows. Where it is filled, a handful of situations dominate: `dirty_tap_water` 6, `stray_dogs` 5, `footpath_encroachment` 4, `park_upkeep` 4, `sewage_backflow_indoors` 4, `fallen_live_wire` 4. Roads has no scenario id on any of its 20 rows.

## The two batches are not the same kind of writing

B00 (ids `B00-001` to `B00-080`) is the more usable synthetic writing. Length and formality vary. Some lines are lowercase, some start with “Sir” or “Bhai,” Roman spelling is inconsistent (`hy`, `nai`, `krwa`), and the request sounds like a person. It is still invented text.

V1 (ids `V1-001` to `V1-080`, source file `pcp_pilot_v1_review.csv`, batch `pilot_v1`) is more formal and more parallel. English rows prefer complete clauses (“Deep potholes near the main market roundabout have made driving almost impossible”). The Urdu and Roman Urdu rows are close translations of the same cards, not independent complaints. The filename `pcp_pilot` is misleading. `record_origin` is `synthetic`. These sentences are not PCP records and must not be cited as portal data.

Treating V1’s three languages as three training rows and one test row would leak the incident. Surface Jaccard does not catch it, because the scripts differ. A within-category token Jaccard of 0.35 or higher found only one same-script pair in the whole pilot: `V1-035` and `V1-037` (Urdu sewerage, Jaccard about 0.37). The real duplication is cross-lingual and cross-batch.

## Families a random split would leak

These are the same situation written more than once. They need one `family_id` each if any of the rows are kept. This list is not every soft paraphrase; it is the groups that are obvious from reading the 160.

| Family | Rows | Shared situation |
| --- | --- | --- |
| Dirty tap water | `B00-023`, `B00-025`, `B00-029`, `V1-022`, `V1-026`, `V1-029` | Brown or foul water from the tap, often with sick children. |
| No supply | `B00-021`, `B00-024`, `V1-021`, `V1-025`, `V1-028` | Taps dry for days. |
| Clean-water burst | `B00-026`, `V1-024`, `V1-027` | Supply main burst, water wasted. |
| Missed van | `B00-011`, `B00-018`, `V1-012`, `V1-018` | Collection vehicle absent for several days. |
| Empty-plot dump | `B00-012`, `V1-013`, `V1-017` | Waste thrown on an empty plot. |
| Manhole cover | `B00-032`, `B00-039`, `V1-032`, `V1-036`, `V1-039` | Cover missing or broken, fall feared. |
| Sewage indoors | `B00-033`, `B00-036`, `V1-031`, `V1-040` | Sewage returning into bathroom or house. |
| Gutter to the mosque | `B00-035`, `V1-038` | Wastewater blocking the way to prayer. |
| Stray dogs | `B00-061`, `B00-069`, `V1-062`, `V1-066`, `V1-069` | Dogs biting or chasing people. |
| Fallen live wire | `B00-053`, `V1-061`, `V1-065`, `V1-068` | Conductor down and sparking. The V1 copies were filed under Public Safety. |
| Park | `B00-074`, `V1-072`, `V1-075`, `V1-078` | Broken swings, long grass. |
| Footpath occupation | `B00-072`, `V1-071`, `V1-076`, `V1-079` | Shops have taken the footpath. |
| Late-night hall | `B00-071`, `V1-073`, `V1-080` | Marriage hall loud past midnight. |
| Lamp blinking | `B00-042`, `V1-042`, `V1-050` | A lamp flickers all night. |
| Lamp on by day | `B00-043`, `V1-043`, `V1-047` | Timer reversed. |
| Voltage and appliances | `B00-052`, `V1-052`, `V1-059` | Voltage burnt or threatens a fridge. |
| Unsafe wall | `B00-063`, `V1-064`, `V1-067` | A wall about to fall on a public path. |

Roads shows the same habit without a shared scenario id. `B00-001`, `B00-005`, `B00-008`, `V1-001`, `V1-005`, `V1-008`, and `V1-009` are all “the road is broken and vehicles suffer.” They should not be treated as seven independent pothole studies.

## Labels against the seed

The category names match the seed exactly: Roads, Garbage, Water, Sewerage, Streetlights, Electricity, Public Safety, Other. Twenty rows each. Nothing was renamed.

The draft review reasons are about the asset, which is the right question. Two files disagree on the hard rows.

`unified_pilot_160.csv` left `suggested_category` blank on 19 rows and described the tension in prose. `unified_pilot_160_policy_v1.csv` filled a suggestion and shortened the reason to a rule number. The complaint text is the same. The 19 ids are:

`B00-032`, `B00-039`, `B00-050`, `B00-053`, `B00-054`, `B00-055`, `B00-057`, `B00-059`, `B00-060`, `V1-032`, `V1-036`, `V1-039`, `V1-054`, `V1-061`, `V1-063`, `V1-065`, `V1-068`, `V1-070`, `V1-074`.

On eight of those, the policy file’s suggestion differs from the category stored on the row:

| Id | Stored category | Policy suggestion | Text, shortened | Policy adopted in `category_annotation_policy.md` |
| --- | --- | --- | --- | --- |
| `B00-050` | Streetlights | Public Safety | Lamp hanging from its wire; please refit it. | Streetlights. The request is to refit the lamp. |
| `B00-054` | Electricity | Other | Bill tripled while the house was locked. | Other. The seed does not cover billing. |
| `B00-059` | Electricity | Other | Meter faulty and estimated bills. | Ambiguous. Equipment and billing are both present. |
| `V1-054` | Electricity | Other | Blank meter and an inflated estimated bill. | Ambiguous, same reason. |
| `V1-061` | Public Safety | Electricity | Live high-voltage wire sparking on the wet road. | Electricity. |
| `V1-065` | Public Safety | Electricity | Urdu equivalent of the live wire. | Electricity. Same family as `V1-061`. |
| `V1-068` | Public Safety | Electricity | Bare wire hanging and sparking. | Electricity. |
| `V1-074` | Other | Public Safety | Stray cattle on the avenue, blocking traffic. | Ambiguous. Do not copy the dog rule across by analogy. |

`review_clear_141.csv` is the other 141 rows. Its `review_reason` uses the word CLEAR, and the policy file uses ACCEPT for the same texts. `human_decision` is empty in the 141-row file as well. The filename overstates what happened. These rows are a draft screen, not a gold set.

## Rows that contradict the seed even where the draft said ACCEPT

Public Safety in the pilot includes crime and traffic-police matters. The seed sentence is “Unsafe structures, open hazards, and urgent civic safety issues.” These four should not enter training as Public Safety:

| Id | What the text asks for |
| --- | --- |
| `B00-062` | Stop one-wheeling at night. |
| `B00-064` | Police patrol because of mobile snatching. |
| `B00-065` | Stop harassment of students at the school gate. |
| `B00-068` | Stop aerial firing from a wedding house. |

`B00-070` (people gathering on an empty plot to use drugs, “police bhejein”) is the same kind of request and should be reviewed with them, not kept as a civic hazard by default.

The following Public Safety rows do match the seed and can stay in the candidate pool after a human signature: dog attacks (`B00-061`, `B00-069`, and the V1 dog rows), collapsing walls, the gas-leak smell in `B00-066`, and the unsecured chemical drums in `B00-067`. The unbarricaded trench rows (`V1-063`, `V1-070`) match Public Safety only while they are not described as sewer manholes. The policy file already treats them as ambiguous against Roads; the annotation policy keeps them in Public Safety when no sewer asset is named, and ambiguous when the hole’s type is unclear. A reviewer still has to sign that.

Manhole rows stored as Sewerage match the new policy (the cover is a sewer asset) and should remain ambiguous in the review file until a person confirms the object is a sewer. They do not need to move to Public Safety.

`B00-009` is a gas-company road cut whose request is the unrepaired road. The draft correctly kept it in Roads. That rule is kept.

`B00-019` and `V1-014` are rubbish set on fire, with cleanup as the request. Garbage is correct. They are one family, not two incidents.

`B00-075` (mosquito spray, no cause) and `B00-076` (low gas pressure, no leak) are correctly outside the seven named services. Other is correct.

`B00-073` (birth certificate), `B00-077` (rickshaw stand), `B00-078` (bus stopped coming), `B00-079` (tree), and `B00-080` (loudspeaker sellers) fit Other and are useful precisely because they are not paraphrases of the park / encroachment / marriage-hall trio that V1 repeats.

## What may be reused, and how

| Disposition | Rows |
| --- | --- |
| Eligible to become one synthetic member of a family, after a human `accepted` decision, counting toward the synthetic ceiling | B00 rows whose label matches the annotation policy, plus at most one language version from each V1 translation trio. |
| Same family, not an extra incident | The other language versions and the B00/V1 pairs in the table above. If kept, `record_origin` stays `synthetic` or becomes `augmented` only when the split rules are applied. They do not add 500 of coverage. |
| Relabel before any reuse | `B00-054` to Other. `V1-061`, `V1-065`, `V1-068` to Electricity, one family with `B00-053`. |
| Not a training label | `B00-062`, `B00-064`, `B00-065`, `B00-068`, and likely `B00-070`. Move to `out_of_scope` unless the product decision in the expansion plan is explicitly reversed. |
| Stay out of train/validation/test until a person chooses | All rows the policy file marks AMBIGUOUS, including billing (`B00-059`, `V1-054`) and cattle (`V1-074`). |

Nothing in the pilot is `real_public`. Nothing in it is a held-out real-world test set.

## Numerical snapshot

| Check | Result |
| --- | --- |
| Rows | 160 |
| Unique strings | 160 |
| `record_origin` | synthetic, 160 |
| Human adjudication | 0 |
| Categories | 8 names, 20 rows each, names match the seed |
| Languages | en 59, roman_ur 51, ur 50 |
| Mean length | 17.6 words |
| Same-script near-duplicate pairs at Jaccard 0.45 | 0 |
| Cross-lingual families identified by reading | 17 groups in the table, plus a Roads cluster |
| Stored label vs policy suggestion | 8 conflicts |
| Crime-like Public Safety labels | at least 4, plus one drug-gathering row to review |
| City or utility names | none |
| PCP text | none, despite the V1 filename |

## Reading of the pilot

The pilot is a useful draft of tone, especially batch B00, and a useful list of boundary cases. It is not a dataset of real complaints, not an adjudicated gold set, and not 160 independent incidents. The V1 half is mostly translated scenario cards. A later 4,000-row corpus should keep B00’s register, discard the idea that translation equals a new example, and apply the seed definitions where the pilot was loose: billing, live wires, manholes, and police matters.
