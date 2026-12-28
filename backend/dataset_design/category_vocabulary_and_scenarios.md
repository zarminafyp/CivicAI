# Category vocabulary and scenario taxonomy

The eight names below are the seed names. Subcategory ids are for coverage tracking. They are not new backend categories.

Illustrative lines are **patterns**, not dataset rows. They show how a phrase sits inside a request. They must not be copied into the CSV as `real_public`, and they should not be copied in bulk as synthetic data either. Writers use the situation, then their own wording.

Roman Urdu has no standard spelling. Where variants are listed (`nahi` / `nai` / `nhi`, `bohot` / `bohat` / `bht`, `hy` / `hai` / `he`), they occur because the writer is typing speech on a phone keyboard. Sohail et al. (PACIS 2018) showed that these variants dominate the feature space of Roman Urdu public-service SMS. A complaint contains them in running text (“pani nai aa raha”), not as a glossary entry.

Code-mixing in this domain is usually an English noun for the asset and Urdu grammar for the demand: “manhole ka dhakkan toota hua hai.” A list of English synonyms with Urdu synonyms beside them does not reproduce that pattern.

Local institutions appear when the citizen names who should come: WASA for water and sewer in Lahore and several other Punjab cities, KWSB in Karachi, CDA in Islamabad, LWMC or the town committee for waste, and the distribution company for power (LESCO, IESCO, FESCO, GEPCO, MEPCO, PESCO, HESCO, QESCO, SEPCO, K-Electric). Naming the utility does not decide the category. The failed asset does. “WASA ne sarak khod di” is Roads if the request is to close the cut.

Frequency hints for Lahore water and sewer come from a 2018 news account of WASA’s own ranking, not from a public microdata file: sewer blockage, then pipe leakage, then shortage, then contamination, then billing, desilting, manhole safety, and ponding (The News, 19 March 2018). PCP Manual 3.0’s municipal menu adds street lights, encroachment, parking and adda, low-hanging wires, stray animals, cleanliness, and street repair as things citizens actually try to report. Those menus shaped the scenario list. They are not quotations of complaints.

## Roads

Seed: “Potholes, broken roads, damaged footpaths, and road maintenance.”

Citizens talk about the surface they drive or walk on. They mention a vehicle, an ambulance, a rickshaw, a school gate, or rain, because that is how they prove the road is the problem. The request is to fill, carpet, patch, or restore.

### Main scenarios

| subcategory | Situation |
| --- | --- |
| `pothole_vehicle_damage` | One or many potholes, often after rain, damaging bikes and cars. |
| `asphalt_peeled_or_sunken` | Surface gone or the road has settled. |
| `road_cut_not_restored` | A utility dug the road and left it. |
| `broken_footpath` | Slabs missing or tilted; people trip. The footpath itself is broken. |
| `speed_breaker_damage` | A broken or oversized speed breaker as a road defect. |
| `gravel_and_dust` | Loose metal or dust from an unfinished patch. |

### Sub-issues

A single pothole at a school gate; a stretch with no asphalt from a bus stop to a block; bricks (`eent`) heaving in a gali; a bridge approach that has settled; patchwork that failed; a kachi road that becomes mud. Rain is usually the moment the complaint is sent, not a separate flood category.

### How people say it

English complaint shape: location, what the surface is doing, who is hurt, then a request. “the road in our street was dug up for some cable work 2 months back and nobody came to repair it.” The lower case and the missing apostrophe are normal. Formal English (“the carriageway has deteriorated”) is a minority and, if it dominates the class, will not match mobile users.

Urdu runs as one sentence with the place first: “ہمارے محلے کی سڑک جگہ جگہ سے ٹوٹ چکی ہے.” Words that carry the category are سڑک, گلی, کھڈا or گڑھا, پختہ, کچی, فٹ پاتھ, مرمت, کھدائی. They appear as the thing that is broken, not as a tag.

Roman Urdu is the same sentence in Latin letters, with the verb of damage and a plea: “road pe itne khaday hain k bike chalana mushkil ho gya hai.” Variants of the hole-word are `khadda`, `khadday`, `khada`, `gaddha`, `gadha`. `sarak` / `road`, `gali`, `toot gya` / `toot gaya` / `toot chuki hai`, `theek krwa dein` / `theek karwa den` / `plz theek krdo`. `plz`, `bhai`, and `sir` are openers, not categories.

Code-mixed shape: “Gas walon ne road khod di thi, ab tak patching nahi hui.” English verbs and Urdu particles in one clause are common; a full English sentence followed by a full Urdu sentence is `mixed`.

Local words: `carpeting` for resurfacing, `patching`, `speed breaker` or `breaker`, `footpath`, `service road`, `double road`, `chowk`, `pull` for a bridge, `masjid wali sarak`.

Short pattern: “Gali 4 ki sarak toot gayi hy, theek karwa dein.”
Longer pattern: the writer stacks duration, who suffers (ambulance, older people, school rickshaw), and a season (“since summer”, “barish ke baad”).

Frustrated forms name the wait and the institution that did not return: “pichle 6 mahine se”, “koi sunwai nahi”, “bhai kitni dafa complaint karain.” Urgency is an ambulance or a school, not a swear word by default. Profanity can occur; do not invent it to make the class look “real.”

### Ambiguous and neighbors

- “Khadde” plus “manhole” or “dhakkan”: if the hole is a missing sewer cover, Sewerage. If it is broken asphalt, Roads.
- Shops on the footpath, surface intact: Other (encroachment), not Roads.
- Malba or household bags on the road: Garbage, unless the request is to repair the pavement under them.
- An open trench with no barricade, and the citizen does not call it a road repair: Public Safety if it is a construction cut; Sewerage if it is a sewer opening.
- “WASA / gas / cable walon ne khoda” decides nothing until the request is read. Restoration of the surface is Roads.

## Garbage

Seed: “Uncollected trash, overflowing bins, and illegal waste dumping.”

The citizen wants waste taken away. Smell, dogs tearing bags, flies, and a child who cannot play are the consequences they use as pressure.

### Main scenarios

| subcategory | Situation |
| --- | --- |
| `missed_collection` | The van, trolley, or sweeper has not come. |
| `overflowing_container` | A drum, skip, or dustbin is full and spilling. |
| `empty_plot_dumping` | An open plot used as a dump. |
| `market_waste` | Mandi or shop waste left at the roadside. |
| `no_bin_so_dumping` | People throw waste on the road because there is no container. |
| `heap_on_fire` | A heap is being burned and the request is still to remove it. |

### Sub-issues

Door-to-door bags (`shopper`) piling up; a jamadar who sweeps only the main road; construction debris (`malba`) dumped as waste; Eid or wedding waste; a corner heap outside a park. LWMC’s public description of heap removal and illegal dumping points matches these situations. It does not give us the sentences.

### How people say it

English is blunt and temporal: “hasn’t come for nine days,” “overflowing again.” Urdu uses کوڑا, کچرا, صفائی, ڈھیر, بدبو, صفائی والا. The question form is common and natural: “آخر ہم کوڑا کہاں پھینکیں؟” That is a complaint, not a riddle.

Roman: `kachra`, `koora`, `kachra gari` / `gari nai aa rahi`, `shopper`, `drum full`, `safai karwao`, `jamadar`. `nai` for `nahi` is frequent in this negative (“gari nai aayi”). `gandagi`, `makkhiyan`, `badbu`.

Code-mix: “Skip overflow ho gaya hai, LWMC wali gari bhej dein.” The English noun is the container; the rest is the request.

Short: “5 din se kachra nahi utha.”
Longer: who dumps (the plot next door, the mandi), how long, and the health or school consequence.

Frustrated: “roz complaint kartay hain,” “smell is unbearable,” “جینا حرام” as a set phrase for stench, not as a religious category. Urgency is disease, children, or a heap against the door.

Burning: “log kooray ko aag laga dete hain, safai karwa dein” stays Garbage because the requested action is cleanup. A factory chimney with no heap is not this category.

### Ambiguous and neighbors

- Blocked drain mentioned as the reason for smell and mosquitoes, and the request is to open the drain: Sewerage.
- Spray request with no waste and no drain: Other.
- Debris left in a road cut the citizen wants filled: Roads if the request is the surface; Garbage if the request is to lift the waste.
- Toxic smoke as the only harm, and the citizen asks to stop a factory: not Garbage. Other, or Public Safety if the text describes an acute danger.

## Water

Seed: “Water supply disruption, leaking pipes, and contaminated water.”

“Pani” alone is not enough. Drinking-water complaints name the tap, the supply hour, the tanker, the motor, or the main. In the WASA ranking reported in 2018, shortage and contamination follow sewer blockage and pipe leakage, and the volume rises in summer. Writers should not make every water row a three-day total outage; low pressure and bad timing are as characteristic.

### Main scenarios

| subcategory | Situation |
| --- | --- |
| `clean_water_no_supply` | Taps dry for hours or days. |
| `low_pressure_or_short_hours` | Water comes briefly, does not reach an upper floor, or only comes at 2 a.m. |
| `dirty_tap_water` | Brown, muddy, or foul supply water. |
| `clean_water_leak` | A supply line is wasting water and killing pressure. |
| `tubewell_or_supply_motor` | The municipal well or pump is down. |
| `tail_end_no_water` | Houses at the end of the line get nothing because others suck the line dry. |

### How people say it

English: “haven’t had a drop,” “doesnt even reach the first floor,” “afraid to use it even for washing.” Apostrophes are often dropped.

Urdu: پانی نہیں آ رہا, نلکا, گدلا, بدبو, ٹینکر, سپلائی بند. The verb of arrival (`آ رہا`) is the supply. Illness of children is the reason they give for calling the water dirty, not a medical category.

Roman: `pani` / `paani`, `nalka` / `nalkay`, `supply`, `pressure`, `tanker`, `tubewell` / `toob well`, `motor kharab`, `hawa aati hai` (the pump runs dry), `matti wala pani`, `peene layak nahi`. Time expressions are local: `raat ko 2 bje`, `aadha ghanta`, `subah wali supply`.

Code-mix: “Supply ka pani brown aa raha hai, line check karwao.” `Line` means the water main.

Local: WASA, KWSB, CDA water, `timing`, `gallon`, `overhead tank`, `sukki line`. A private tanker is mentioned as the coping cost (“tanker khareed khareed kar thak gaye”), which is evidence of no supply, not a complaint about the tanker business.

Short: “Teen din se pani nahi.”
Longer: who is in the house (a patient, small children), which floor, which hour the water used to come.

Frustrated: repeated tanker cost, a helpline that is silent, neighbors with motors pulling the whole line. Urgent when a patient or infants have nothing to drink. Do not turn every row into an emergency; most supply complaints are angry and tired rather than panicked.

### Ambiguous and neighbors

- “Ganda pani” in the gali, from a gutter: Sewerage.
- A pipe burst: Water only if it is the supply. “Pani ki line” in Roman often means supply; “sewer line” or “gutter” does not.
- A water bill with normal supply: Other. The seed does not mention billing. WASA’s reported mix does include billing; under our seed those rows are Other, not Water.
- Rainwater in a pothole: Roads, unless a blocked drain is what they ask to clear.

## Sewerage

Seed: “Overflowing manholes, blocked drains, and sewage leaks.”

This is the largest WASA complaint type in the 2018 account. The vocabulary is gutter, nali, nullah, manhole, and sewage coming the wrong way. Monsoon ponding belongs here when the drain was not cleaned.

### Main scenarios

| subcategory | Situation |
| --- | --- |
| `blocked_gutter` | A gutter or nali is choked and wastewater is in the street. |
| `sewage_backflow_indoors` | Toilets or floor drains push sewage into the house. |
| `overflowing_manhole` | A manhole is surcharging. |
| `missing_or_broken_cover` | The sewer cover is missing or broken. |
| `nullah_not_desilted` | An open drain or nullah was not cleaned; rain has nowhere to go. |
| `sewage_in_shops_or_mosque` | Wastewater blocking a specific public trip, such as the way to the mosque. |

### How people say it

English uses both “gutter” and “drain,” and “backs up into our bathroom.” “Manhole cover is missing” is a complete complaint.

Urdu: گٹر, نالی, نالہ, گندا پانی, ابلنا, بند, ڈھکن, سیوریج. “گٹر ابل رہا ہے” is the ordinary image of a surcharging line. تعفن and مچھر are attached reasons.

Roman: `gutter band hai`, `ganda pani`, `nali`, `nullah` / `nala ubal gaya`, `manhole ka dhakkan`, `dhakkan toota`, `washroom ka pani wapas aa raha hai`, `nikasi nahi hui`. Spelling of the cover: `dhakkan`, `dhakan`, `dakan`.

Code-mix: “Main sewer choke hai, ghar ke washroom mein backflow ho raha hai.”

The indoor backflow complaint is more ashamed and more urgent than a street gutter. Writers naturally say “foran” or “فوراً” there. A street gutter complaint more often says “kal se” or “kai hafte se.”

### Ambiguous and neighbors

- Missing cover on a **sewer** manhole: Sewerage, including when the citizen fears a fall. The seed names overflowing manholes. The fall is why they are writing today.
- A hole that might be a road collapse or a cable trench, with no sewer word: ambiguous, not a guess.
- An unbarricaded construction trench: Public Safety.
- Mosquitoes named, and the blocked drain is the thing they want opened: Sewerage. Mosquito spray alone: Other.
- Clean-water main burst: Water, even if the street is flooded. The water is supply water, and they usually say so because they are angry about the waste.

## Streetlights

Seed: “Non-functional, flickering, or damaged streetlights.”

The citizen is talking about a public lamp: a pole, a bulb, an LED, a timer. Darkness after maghrib, women avoiding the street, and a lamp that blinks outside a bedroom window are the reasons. The asset is still the lamp.

### Main scenarios

| subcategory | Situation |
| --- | --- |
| `lamp_out` | One or many public lamps stay off at night. |
| `flickering_lamp` | A lamp blinks all night. |
| `on_during_day` | Timer is reversed: on by day, off by night. |
| `new_lamp_failed` | A replacement died within days. |
| `damaged_fixture` | The head is broken or hanging from the lamp’s own wire and they want it refitted. |

### How people say it

English: “streetlights are dead,” “pitch dark after maghrib,” “pls fix or replace the bulb,” “check the timer.” `Maghrib` as the time marker is natural in Pakistani English and should not be “corrected” to “after sunset” in human-written rows.

Urdu: اسٹریٹ لائٹ, بتی, بلب, کھمبا, اندھیرا. “رات کو مکمل اندھیرا” is the standard consequence clause.

Roman: `street light kharab`, `bulb`, `khamba`, `andhera`, `raat ko kuch nazar nahi`, `timer theek karo`, `din ko jalti rehti hai`. `Light` alone is dangerous for annotators: in Electricity, `light` means power. In this category the noun is `street light` or a pole outside.

Code-mix: “Pole number 24 ki LED flicker kar rahi hai.”

Short: “Chowk wala bulb toota hua hai.”
Longer: how many poles, since when, who is afraid to walk.

A lamp hanging by its wire, with the request “dobara fit karein,” is Streetlights. A distribution conductor lying across the road is not.

### Ambiguous and neighbors

- “Light nahi” with no street, no pole, and no house: ambiguous between Streetlights and Electricity.
- A leaning pole that carries the neighborhood supply, not a lamp: Electricity.
- Crime fear in a dark street: still Streetlights. Do not relabel as Public Safety.
- A park lamp is still Streetlights if it is a public lamp. Broken swings in that park are Other.

## Electricity

Seed: “Exposed cables, sparking poles, and neighborhood power faults.”

This is the distribution network in the neighborhood: outage, voltage, transformer, phase, low or bare wires. It is not the street lamp and not, by itself, the bill.

Pakistani power complaints have a specific vocabulary that US 311 text will not supply: `load shedding`, `bijli`, `light gayi`, `kunda`, `phase urr gaya`, feeder trip, and the name of the distribution company. Those have to come from human-written rows. Importing San Diego “power outage” text can cover only the overlapping situation, and only in English.

### Main scenarios

| subcategory | Situation |
| --- | --- |
| `neighborhood_outage` | The block has been without power, often with a helpline that does not answer. |
| `unscheduled_shedding` | Cuts that do not match the announced schedule. |
| `voltage_fault` | Low or jumping voltage; appliances have burnt. |
| `transformer_or_phase` | Transformer sparking, humming, or one phase dead so half the street is dark. |
| `exposed_or_low_conductor` | A live or bare wire down, or conductors hanging low over the road. |
| `leaning_power_pole` | A distribution pole leaning onto a wall or the street. |

### How people say it

English in Pakistan often says “light” for electrical supply: “Power has been out in our block since 6 am.” “Voltage keeps fluctuating, our fridge already burnt out” ties the fault to a damaged appliance. That consequence is typical and should not be relabeled as a consumer-court case.

Urdu: بجلی, لائٹ, لوڈ شیڈنگ, ٹرانسفارمر, وولٹیج, تار, کھمبا, فیز. “بجلی بند ہے” is an outage. “تار ننگی ہے” or “چنگاریاں” is the hazard the seed names directly.

Roman: `light chali gayi` / `light gayi hui hai`, `load shedding`, `schedule se hat ke`, `transformer`, `phase`, `voltage up down`, `bijli ki taar`, `neechay latak rahi hai`, `sparks`. Variants: `bijli` / `bijlee`, `taar` / `taarein` / `wire`, `kharab` / `khrab`.

`Kunda` is a hooked illegal connection. A complaint about a kunda that is sparking or stealing the line is Electricity. A general accusation of theft with no electrical fault is not a reason to stretch the category; mark it ambiguous.

Code-mix: “Feeder trip ho gaya hai subah se, helpline nahi uthati.”

Billing words (`bill`, `andaza bill`, `meter reading`) belong in the ambiguous or Other discussion below. They are common in real life and rare in the seed definition, which is why the policy refuses to hide them inside Electricity.

Short: “Raat se light nahi.”
Longer: hours of outage, weather (“mild weather” or extreme heat as the reason the cut is intolerable), which appliances died, which half of the gali still has one phase.

Urgent rows are the live conductor and the sparking transformer. Citizens write “children are walking past it” or “foran team bhejen.” That urgency stays in Electricity.

### Ambiguous and neighbors

- Street lamp: Streetlights, even if the lamp’s wire is visible.
- Live distribution wire: Electricity, not Public Safety.
- Pure high bill, supply otherwise fine: Other.
- Dead meter display plus an estimated bill: ambiguous (equipment fault and a billing dispute).
- Gas: not Electricity. A leak is Public Safety. Low cooking pressure is Other.

## Public Safety

Seed: “Unsafe structures, open hazards, and urgent civic safety issues.”

The department blurb also says encroachments. This taxonomy follows the **category** sentence. Public Safety is a wall about to fall, an open excavation that is not a sewer, a gas leak, attacking stray animals, and similar immediate civic hazards.

It is not the police. The pilot put one-wheeling, mobile snatching, harassment of students, and aerial firing here. Those are out of scope for this label. PCP Manual 3.0 lists police under Law & Order, and lists stray animals under municipal services. The animal case can fit Public Safety when the animal is an immediate public hazard. The crime case cannot.

### Main scenarios

| subcategory | Situation |
| --- | --- |
| `collapsing_structure` | A wall, facade, or abandoned building leaning over a public way. |
| `unbarricaded_excavation` | A construction or cable trench left open, with no sewer asset named. |
| `gas_leak` | Smell or hissing of gas, fear of explosion. Not low pressure. |
| `stray_dogs_attack` | Dogs biting or chasing people on a public street. |
| `hazardous_material_public` | Drums or chemicals stored so they can spill or burn onto a public path. |

### How people say it

English: “about to collapse onto the footpath,” “left it completely unbarricaded,” “bitten two people near the park.” The structure complaint describes lean, cracks, and who walks underneath. The dog complaint gives a count of bites or says the dogs chase schoolchildren.

Urdu: دیوار گرنے کو ہے, خستہ, راہگیر, گیس کی بو, آوارہ کتے, کاٹ لیا. The gas-leak sentence is short and frightened: “ڈر لگ رہا ہے.”

Roman: `deewar jhuk gayi hai`, `gir sakti hai`, `awara kutte` / `awara kuttay`, `kaat liya`, `gas ki smell`, `leak`, `khudai`, `bina barrier`, `gehr a gaddha`. `Kutta` / `kutte` / `kutton` are the ordinary plural pattern.

Code-mix: “Boundary wall lean kar rahi hai footpath ki taraf.”

Frustrated and urgent language is appropriate here because the seed says urgent civic safety: “kisi bhi waqt,” “foran,” “someone is going to get killed” belongs to this category only when the hazard is one of the scenarios above. The same phrase about one-wheeling does not pull one-wheeling into the category.

### Ambiguous and neighbors

- Sewer manhole cover: Sewerage.
- Sparking transformer or a conductor down: Electricity.
- Stray cattle blocking a road, no attack: ambiguous. Do not copy the dog rule onto cattle by analogy without a reviewer. PCP lists stray animals as a municipal item; our seed’s “open hazards” can cover a herd in the carriageway, and Other can cover a nuisance. That disagreement is why the row is ambiguous.
- Dogs only barking at night, no chase and no bite: not Public Safety. Other if it is a noise complaint, or rejected if it is a private-neighbor dispute with no public request.
- Encroachment: Other, unless the text’s real request is a collapsing structure or an open hazard the encroachment has created.
- Low gas pressure at breakfast: Other. The word “gas” is not the leak scenario.

## Other

Seed: “General civic complaints requiring manual triage.”

Other is a real class with its own situations. It is not “everything left over,” and it is not where uncertain Roads rows go. Hashemi (2022) found that Other is the class automatic labelers and source systems both get wrong. Keep it for civic issues this backend has no named service for.

### Main scenarios

| subcategory | Situation |
| --- | --- |
| `park_upkeep` | Broken swings, uncut grass, a park that is no longer usable. Not a park lamp (Streetlights) and not a waste heap (Garbage). |
| `noise_hall_or_speaker` | A marriage hall, mosque speaker used for a sale, or similar public noise. |
| `footpath_encroachment` | Stalls or boards on an intact footpath. |
| `tree_obstruction` | Branches into a house or across a path, and the request is cutting, not waste collection. |
| `document_or_office_delay` | A civic certificate stuck at an office. |
| `transport_stoppage` | A bus or wagon that no longer runs. |
| `low_gas_pressure` | Cooking gas too weak to light, no leak. |
| `vector_spray` | A request to spray when no drain and no garbage cause is given. |
| `parking_or_adda` | A rickshaw or bus stand blocking a gate. PCP’s municipal menu lists parking / adda separately from roads. |

### How people say it

These complaints name an institution that is not one of the seven departments: union council, marriage hall, park, SNGPL or SSGC for low pressure, a bus route, a loudspeaker. English is often a narrative of repeated visits (“I have visited the union council office four times”). Urdu for parks uses جھولے, گھاس, پارک. Encroachment uses تجاوزات, فٹ پاتھ, قبضہ. Roman: `footpath pe kabza`, `jhoolay tootay`, `loud speaker`, `gas pressure kam hai`, `bus aati hi nahi`, `darakht ki shakhen`.

Code-mix is especially natural for encroachment and noise because the nouns are English: “Shopkeepers ne footpath pe display laga di hai.”

Short: “Gas pressure bohat kam hai subah.”
Longer: exams, patients, or a shop that cannot open a shutter. Those details tell the triager why it matters. They do not create a new category.

### Ambiguous and neighbors

- Broken footpath slabs: Roads, even outside a school.
- Waste in a park: Garbage. Broken equipment in that park: Other. Both requests in one text: ambiguous.
- Dark park path because lamps are dead: Streetlights.
- Factory noise and smoke with no waste to collect: Other, unless the text is an acute safety hazard (Public Safety).
- A high electricity bill: Other, as a triage item, not Electricity.
- A water bill: Other, not Water.
- Snatching, harassment, aerial firing, one-wheeling: not Other either. `out_of_scope`. Other would teach the model that crime prose is a municipal triage class. The product can still show a polite refusal in the app later; that behavior does not require gold labels inside the 4,000.

## Cross-category language traps

These are the expressions that will dominate errors if the training text is naive.

| Expression | Usual reading | When it flips |
| --- | --- | --- |
| `light` / `لائٹ` | Electricity if the house or the gali has no power | Streetlights if a pole, bulb, or “street light” is named |
| `ganda pani` / `گندا پانی` | Sewerage if it is in the street from a gutter | Water if it comes from the tap |
| `khadde` / `گڑھے` | Roads | Sewerage if a cover or manhole is the hole |
| `pipe` / `line` | Water if it is supply or a nalka | Sewerage if it is a sewer or gutter line |
| `khamba` / `pole` | Streetlights if it carries a lamp | Electricity if it is a power pole or transformer pole |
| `machhar` / mosquitoes | Follow the cause they name | Other if they only ask for spray |
| `gas` | Public Safety if they smell a leak | Other if the stove will not light |
| `footpath` | Roads if the slabs are broken | Other if people have occupied it |
| `WASA` | Water or Sewerage according to the fault | Roads if the only remaining problem is the unrestored cut |

## Scenario coverage rule

Every main-scenario id in this file must appear in the accepted data for its category. None of them may be more than 15% of that category. The pilot already over-produced a few of them (`dirty_tap_water`, `stray_dogs`, `footpath_encroachment`, `park_upkeep`) by translating one card into three languages and, in places, into a second batch. Those translations are one family, not several scenarios.
