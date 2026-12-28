# Dataset schema, provenance, duplicates, and splits

No training rows are created by this document. It fixes the columns and the rules the later build has to follow.

## Core columns

These are the columns requested for every candidate row.

| Column | Required content |
| --- | --- |
| `record_id` | Stable id, `CC-` plus six digits. Never reused. Pilot ids (`B00-001`, `V1-001`) stay as they are when those rows are imported into the candidate pool. |
| `complaint_text` | The text the model will see. For `real_public`, this is the source description after the PII edits below and nothing else. |
| `language` | One of `en`, `ur`, `roman_ur`, `mixed`. Rules are in the annotation policy. |
| `category` | One of the eight seed names, or empty when `review_status` is `rejected` or `out_of_scope`. |
| `subcategory` | A snake_case scenario id from `category_vocabulary_and_scenarios.md`, such as `clean_water_no_supply`. Empty if the text was rejected before a scenario was assigned. Subcategory is documentation for coverage. It is not a ninth model label. |
| `source` | A short source key: `san_diego_get_it_done`, `louisville_metro_311`, `human_team`, `synthetic_scenario`, `pilot_b00`, `pilot_v1`, `augmented`. |
| `source_url` | For real public rows, the dataset page URL from `research_sources.md`. For project-authored rows, empty, or the path of the scenario card. Never an invented http link. |
| `record_origin` | One of `real_public`, `human_written`, `synthetic`, `augmented`. |
| `original_text_id` | For real public rows, the city’s service-request id. For `augmented`, the `record_id` of the text that was paraphrased. For a human or synthetic row that is not derived, this equals `record_id`. |
| `review_status` | One of `pending`, `accepted`, `ambiguous`, `rejected`, `out_of_scope`. |
| `review_reason` | One sentence pointing at the annotation rule. Empty only while `pending` and not yet opened. |

`category` on an `ambiguous` row is the lead label, not a gold label. Supervised learning uses `review_status = accepted` only.

## Companion columns required for leakage control

The eleven columns above cannot express a translation family. These extra columns are part of the schema. Dropping them would make the split rule unenforceable.

| Column | Content |
| --- | --- |
| `family_id` | Shared by every row that is the same complaint in another language, a paraphrase, or a near-duplicate. Format `FAM-` plus six digits. |
| `split` | Empty until the split is frozen. Then one of `train`, `validation`, `test`, `ambiguous_pool`, `out_of_scope`, `external_test_pk`. |
| `pii_action` | `none`, `redacted`, or `excluded`. |
| `license_note` | For `real_public`, the license sentence copied from the dataset page on the day of download. Empty otherwise. |
| `writer_id` | Anonymous coder for the human author or annotator pair, so we can spot one person writing half a category. Not a real name. |
| `parent_record_id` | For `augmented` and for a translation made from a specific parent. Empty if the row is an original. |

`external_test_pk` is reserved and is empty in this phase. It is not filled with synthetic text “standing in” for real complaints.

## Allowed values of `record_origin`

| Value | Meaning | Forbidden move |
| --- | --- | --- |
| `real_public` | Verbatim public description from a source marked “Text, reusable” in the register. | Do not translate it and keep this value. A translation is a new row with `human_written` or `synthetic`, a new `record_id`, and the same `family_id`. |
| `human_written` | A person wrote it as an original example or as their own past experience, with PII removed, and signed the writer note. | Do not mark it real because it “could have happened.” |
| `synthetic` | Written from a scenario card by a model or by a person deliberately inventing a typical complaint, including the existing 160 pilot rows. | Do not mark it `human_written` just because a person edited two words. |
| `augmented` | A paraphrase, spelling variant, or back-translation of one existing row. | Exactly one parent. Same `family_id` as the parent. Same `split` as the parent. |

The pilot files already use `synthetic` for all 160 rows. That value stays.

## PII

Real 311 descriptions sometimes contain a house number, a phone number, or a name. Pakistani writers will be tempted to use a real address “to make it realistic.”

Before a row can be `accepted`:

- Remove phone numbers, CNICs (13 digits, with or without dashes), email addresses, and social-media handles.
- Replace a person’s name with a role if the role matters (“the guard”, “the patient”) or delete it.
- Do not keep a house number plus a street plus a city together. A neighborhood or a fictional block is enough (“Gali 4”, “Block C”).
- Do not import `lat`, `lng`, `street_address`, or ZIP from S01 or S02. Those columns are dropped at extract time, before anyone labels.
- If redaction would delete so much of the sentence that the complaint disappears, set `pii_action = excluded` and `review_status = rejected`. Do not rewrite the sentence to fill the gap and still call it `real_public`.

Redaction is the only edit allowed on `real_public` text. Spelling, translation, and “making it sound Pakistani” are not allowed on that row.

## Near-duplicate policy

A family is the unit that must not cross splits. Two rows are the same family when any of the following is true:

1. They share a `parent_record_id` or were created as translations of one card.
2. After the normalization below, their character 5-gram Jaccard is at least 0.85, or their token Jaccard is at least 0.60, and they are in the same script.
3. A reviewer marks them as the same situation told again, even if the scores are lower. This third path is mandatory for cross-script pairs, because Urdu and English Jaccard will not see a translation.

Normalization for the automatic check, applied to a copy, never to `complaint_text`:

- Unicode NFKC.
- Lowercase Latin letters only.
- Collapse whitespace and strip punctuation.
- Do not stem Urdu and do not map Roman variants (`nai` / `nahi`) in this pass. Variant spelling is signal. A later normalization experiment can be a separate column.

Thresholds are starting points. On the first 200 accepted rows, sample 50 pairs just below and 50 just above each threshold and adjust once. Record the chosen thresholds in this file. Do not keep retuning them after the split is frozen.

The automatic check will miss the main failure mode of the current pilot: the same scenario written in English, Urdu, and Roman Urdu with little shared surface form. Family ids for those rows are assigned by hand from the scenario, not by Jaccard. `pilot_160_audit.md` lists the families already visible.

Template leakage is a second check. If more than a third of the content words of a new row are the same content words as another row in the same subcategory and language, the row is blocked until a reviewer says it is a genuinely different incident (different asset, different failure, different request). “Deep potholes near the market” and “deep potholes near the roundabout” are the same family.

## Splits

Only `review_status = accepted` rows are placed in `train`, `validation`, or `test`.

| Split | Share of accepted rows | Role |
| --- | --- | --- |
| `train` | 70% | Fine-tuning. |
| `validation` | 15% | Thresholds, early stopping, category-wise error review. |
| `test` | 15% | Reported once. Not used to pick checkpoints. |
| `ambiguous_pool` | all ambiguous rows | Human-review set. Not a score. |
| `out_of_scope` | police-only and non-complaints we keep for analysis | Not an eighth training class unless a later product decision adds a reject head. |
| `external_test_pk` | empty until an authorized Pakistani extract exists | The only split that may be described as real-world Pakistani performance. |

Assignment algorithm:

1. Group accepted rows by `family_id`.
2. Give each family the category of its members (families do not mix categories; if they would, the family is split into two ids only when the annotation policy says they are actually different complaints).
3. Stratify families by category and by the set of languages inside the family.
4. Assign the whole family to one split with a fixed seed (`20261217`) so the draw is repeatable.
5. Check that each category has all four language codes in train, and at least three language codes in validation and in test. If a language is missing, move the smallest eligible family. Do not break a family to fix the count.
6. Check that no `original_text_id` and no `parent_record_id` appears in two of train, validation, and test.
7. Freeze `split`. New paraphrases of a frozen row inherit that row’s split. They are not a way to top up the test set.

Real public families and Pakistani families are stratified inside the same three splits so the test set is not secretly all American English and the train set all Urdu. The evaluation report must still publish accuracy **by** `record_origin` and **by** `language`. A single accuracy number would hide a model that only works on San Diego English.

`external_test_pk` is never built by holding out synthetic rows. If an authorized extract arrives later, it is labeled with this policy, deduplicated against the entire 4,000, and any family that matches an existing family is discarded from the external test rather than moved. The external test is then reported separately. It does not replace the in-project test set, because the in-project test set is the only one that covers Urdu and Roman Urdu until that extract exists.

## Quotas that protect the label

These caps apply to the accepted 4,000 (500 per category). They are ceilings. A category may sit under its real-public ceiling. The gap is not filled by unrelated text.

| Origin | Share of the 4,000 | Share inside one category |
| --- | --- | --- |
| `real_public` | at most 12% (480) | at most 75 rows, and only where the description maps under the annotation policy |
| `human_written` | about 60% (2,400) | about 300 |
| `synthetic` | at most 18% (720), including any pilot rows that pass review | at most 90 |
| `augmented` | at most 10% (400) | at most 50, and at most one augmentation per family |

Language targets for the 4,000, counted after origin caps:

| Language | Target count | Why it will not be exact |
| --- | --- | --- |
| `en` | 1,400 | All `real_public` rows are English, so English will bunch in Roads, Garbage, Water, Sewerage, and Streetlights. |
| `roman_ur` | 1,100 | This is the main mobile register and needs the spelling variation described in the vocabulary file. |
| `ur` | 900 | Nastaliq script, the register XLM-R has actually seen in pretraining. |
| `mixed` | 600 | Clause-level code-switching, not a list of English nouns. |

If San Diego and Louisville do not yield 75 clean, mappable descriptions for a category, that category’s `real_public` count stays lower. Electricity in particular will be thin: US descriptions of load shedding, *kunda*, and disco billing culture are not those cities’ descriptions. Public Safety will be thin for the same reason. Other is the thinnest: a foreign “Other” or “General” label is not imported, because Hashemi (2022) shows that class is where the source label is most often wrong.

## Build order

The order is part of the schema’s integrity, not a suggestion.

1. Freeze this policy and the scenario ids.
2. Human-write and double-annotate.
3. Only then download S01 and S02 descriptions for the mapped service names, drop location fields on ingest, redact, annotate, and stop at the ceiling.
4. Review the 160 pilot rows into families. Accepted ones consume the synthetic ceiling. They are not extra.
5. Add augmentations last, inside existing families and splits.
6. Run the duplicate check. Then freeze the split file. Then, and only then, any training discussion can start.
