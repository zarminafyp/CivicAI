# Dataset expansion plan

Phase 1 stops here. This plan says how a later phase may build about 4,000 accepted records. It does not contain those records, and it does not train XLM-RoBERTa.

## What 4,000 means

The target is **500 accepted rows in each of the eight seed categories**, 4,000 in total, inside `train`, `validation`, and `test`.

On top of that, not inside the 4,000:

- an `ambiguous_pool` of border cases, aimed at roughly 40 to 60 per category boundary that the vocabulary file marks as confusable;
- an `out_of_scope` file for police-only and non-complaint text, kept so we can see what the app will actually receive, and not used as Public Safety or Other;
- an empty `external_test_pk` directory.

Five hundred rows of one category that are paraphrases of twenty situations would not be 500 training examples. The coverage rule is the real target: each category must include every **main scenario** in `category_vocabulary_and_scenarios.md`, and no main scenario may exceed 15% of that category’s accepted rows. Sub-issues can be thinner. A main scenario with fewer than eight accepted rows after the build is a hole, not a reason to paraphrase the eight into fifty.

## Why the mix is not “500 real Pakistani complaints”

`research_sources.md` is the constraint.

- PCP, CDA, WASA, and LWMC hold real Pakistani complaints. They are not public, and this project will not scrape them.
- The reusable citizen-written text we can point to is English, from San Diego Get It Done (`public_description`) and Louisville Metro 311 (`description`). Many of those strings are a few words long. Many service types (graffiti, parking, recycling carts, code enforcement) do not map to our eight categories and will be left unused.
- Urdu, Roman Urdu, and code-mixed rows have to be written by people, or clearly marked synthetic.

So the 4,000 cannot be described as a real Pakistani corpus. The honest description, including in the FYP report, is:

> A research-informed multilingual complaint corpus: a minority of licensed English municipal descriptions, a majority of human-written Pakistani-language examples, and a capped, labeled synthetic remainder. Real Pakistani portal text is not included.

## Per-category budget

Numbers are targets. The real-public cell is a maximum.

| Category | real_public max | human_written | synthetic max | augmented max | Accepted total |
| --- | --- | --- | --- | --- | --- |
| Roads | 75 | 300 | 75 | 50 | 500 |
| Garbage | 75 | 300 | 75 | 50 | 500 |
| Water | 60 | 320 | 70 | 50 | 500 |
| Sewerage | 60 | 320 | 70 | 50 | 500 |
| Streetlights | 75 | 300 | 75 | 50 | 500 |
| Electricity | 40 | 340 | 70 | 50 | 500 |
| Public Safety | 40 | 340 | 70 | 50 | 500 |
| Other | 15 | 360 | 75 | 50 | 500 |
| **Total** | **440** | **2,580** | **580** | **400** | **4,000** |

The real-public total is 440, under the schema ceiling of 480. Electricity, Public Safety, and Other are lower because US 311 wording matches those seed definitions less often. Unused ceiling is not reallocated to Roads to “keep the English count high.”

If a download produces fewer than the maximum mappable, non-duplicate descriptions, human-written rows fill the category up to 500. Synthetic and augmented cells do not grow to fill a real-public shortfall.

Language inside each 500, after that substitution:

- Roman Urdu about 28%
- Urdu script about 22%
- English about 35% where real public rows exist, and about 20% in Electricity, Public Safety, and Other
- Mixed about 15%

Writers should vary length on purpose. The pilot’s mean is 18 words and its maximum is 39. Real mobile complaints include both a six-word line and a four-sentence story. Each category’s human-written slice should be about one third under 12 words, one third 12 to 30 words, and one third 31 to 80 words. Do not generate a wall of identical length.

## Where each kind of row comes from

### Human-written (the core)

Writers work from a scenario card: category, subcategory, language, and one concrete situation (“tubewell motor dead for a week, whole mohalla”). They do not work from a seed sentence to paraphrase.

A card specifies the failure and the request, not the wording. Two writers given the same card must not both be used if their texts fall in the same near-duplicate family. The second text is kept only as an alternate inside that family, and then the augmentation cap applies.

Each writer signs a one-line note: the text is their own wording; any real incident has names, phone numbers, and exact house addresses removed; the row is `human_written`, not `real_public`.

At least two people write in each language. One person’s Roman spelling habits must not become the whole Roman Urdu class. Sohail et al. (2018) showed that Roman Urdu classification is dominated by spelling variants; a corpus typed by one student will understate that.

Double annotation uses `category_annotation_policy.md`. Rows that do not reach `accepted` never enter the 500.

### Real public (the capped English slice)

Download only after the license control on the dataset page is copied into `license_note`.

Ingest columns:

- San Diego: `service_request_id`, `service_name`, `service_name_detail`, `public_description`.
- Louisville: `service_request_id`, `service_name`, `description`.

Do not ingest address, latitude, or longitude.

Candidate service names, to be confirmed against the live value lists at download time, are only those that can meet our seed definitions. Illustrative, not a permission to map by keyword:

- Roads: pothole, pavement, sidewalk surface.
- Garbage: missed collection, illegal dumping, overflowing container.
- Water: water leak, no water, dirty water, where the description shows potable supply.
- Sewerage: sewer, manhole, blocked drain.
- Streetlights: street light out, street light on all day, damaged street light.
- Electricity: only descriptions that are actually about a distribution wire, outage, or transformer. A row whose service name is “street light” is Streetlights even if the word “power” appears.
- Public Safety: dangerous tree limb or collapsing structure only when the description matches the seed. Animal complaints only when the description is an attack or an immediate public hazard, not a noise complaint about a dog.
- Other: do not pull the source class named Other.

A keyword hit is not a label. A person applies the annotation policy to the description. Parent/child duplicate reports in San Diego (the city already stores `service_request_parent_id`) contribute at most one row per parent id.

### Synthetic (capped, and includes the pilot)

New synthetic text is allowed only from scenario cards that are still under the 15% coverage cap, and only with `record_origin = synthetic`.

The existing 160 rows compete for the same cap. They are not a free head start. `pilot_160_audit.md` says which families are translations of one another and which Public Safety labels contradict the seed. After a human `human_decision`, an accepted pilot row counts as one synthetic row in its family. The rest of that family does not also enter the 4,000 as if they were new incidents.

No new synthetic batch is generated by asking a model to “write 50 more like B00-008.” That is how the pilot’s V1 half became parallel translations.

### Augmented (last, smallest, same split)

Augmentation is a paraphrase, a Roman spelling variant, or a code-mix rewrite of an **accepted** parent.

- One augmentation per family until every category is otherwise complete. The cap is 50 per category, not a target to hit.
- Same `family_id`, same `split`, `record_origin = augmented`, `parent_record_id` set, `original_text_id` set to the parent.
- The paraphrase must change the wording enough that it is not an exact copy, and must not change the asset or the request. If it changes the asset, it is a different complaint and needs its own family and a fresh annotation.
- Do not augment `real_public` rows into Urdu under the real label. An Urdu version of a San Diego sentence is `human_written` or `synthetic`, same family, and it is Pakistani language practice, not a San Diego report.

## What we will not do to reach 4,000

- We will not scrape PCP, CDA, utility portals, Facebook groups, or WhatsApp forwards.
- We will not translate the training set to English to match Ilyas and Sharifi (2026). Their translation step was for sentiment on an authorized extract. Our classifier has to read the original language.
- We will not back-translate the 160 into more languages and call the result a new corpus.
- We will not assign NYC, San Diego, or Louisville coordinates to Pakistani text. Coordinates are not in the schema.
- We will not relabel a foreign category by keyword and skip reading the description.
- We will not put snatching, harassment, aerial firing, or one-wheeling into Public Safety to keep that class “colorful.” Those rows can exist only in `out_of_scope`.
- We will not publish a leaderboard number from `external_test_pk` while that split is empty.

## Suggested work packets for a later phase

These are review gates, not a promise that the packets already exist.

| Packet | Done when |
| --- | --- |
| P0. Policy sign-off | This folder is accepted, including the Public Safety correction of the pilot. |
| P1. Writer calibration | 200 human-written rows, all eight categories, all four language codes, two annotators, kappa reported. Rules edited if kappa is under 0.75. |
| P2. Human-written bulk | Category totals reach the human-written column, coverage cap respected, PII pass complete. |
| P3. Licensed English extract | License note stored, location fields dropped, mapping review done, ceilings respected. |
| P4. Pilot adjudication | Every one of the 160 has a non-empty `human_decision`. Families assigned. Seed conflicts relabeled or moved to `out_of_scope`. |
| P5. Augmentation and freeze | Duplicate report clean. Splits assigned with seed `20261217`. Schema check passes. |
| P6. External test, only if a letter arrives | Authorized extract, deduplicated against all families, reported separately. |

Training is not a packet in this phase.

## How the FYP should talk about quality

Report these counts in the thesis, not a single accuracy line:

- accepted rows by category, language, origin, and split;
- ambiguous and out-of-scope counts;
- kappa on the calibration set;
- number of families, and the maximum family size (the cap is one accepted incident plus at most one augmentation);
- percentage of test rows whose family also appears in train (the required value is zero);
- test metrics by language and by origin.

State in the limitations section that Urdu and Roman Urdu rows are human-written or synthetic, that English includes a US municipal slice, and that no claim of accuracy on live PCP text is made until `external_test_pk` exists.

## Review questions before any row is written

1. Is the Public Safety boundary accepted, namely that crime-only reports are out of scope rather than Public Safety?
2. Is the manhole-cover rule accepted, namely Sewerage when the object is a sewer manhole?
3. Is the billing rule accepted, namely pure bill disputes go to Other?
4. Are the origin ceilings accepted, even though they mean the corpus is not mostly “real data”?
5. Is the empty external Pakistani test set acceptable in the FYP methodology chapter?

If any answer is no, change this plan before writing complaints. Do not patch the labels afterwards to match a model that was already trained.
