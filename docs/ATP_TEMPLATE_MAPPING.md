# ATP template mapping (v1)

Generated from `config/atp-template-map.v1.json` by `scripts/build-template-map.mjs`. Do not edit by hand.

Locations: **table** = n-th top-level table in the document body (1-based), **row** = 0-based `<w:tr>`, **cell** = 0-based `<w:tc>` in that row (not the grid column), **img** = 0-based picture inside the cell. Every entry also asserts a label text at a known location; if the label is not found the generator refuses to run.

## Scope

- Included: cover, content table, Site Location (Google Earth) data + Delivery Note, and all "Installation Photo" tables through GPS Installation.
- Excluded: everything from the paragraph "SITE ACCEPTANCE DOCUMENT CHECKLIST" onward (BTS VSWR Test, Capture Integration Test, Capture Device Serial Number, etc.). The output document ends before it, and the table-of-contents rows for those sections are removed.
- Signature table on the cover (Surge / PMO / NOKIA) is left untouched for humans to sign.

## Photo slots (74)

| Slot id | Label | Section / group | Table,Row,Cell,img | Mode | Required | Label source |
|---|---|---|---|---|---|---|
| `dn_1` | Delivery Note image 1 | Delivery Note / Delivery Note | 4,7,0,0 | stack | yes | template |
| `dn_2` | Delivery Note image 2 | Delivery Note / Delivery Note | 4,7,0,1 | stack | no | template |
| `dn_3` | Delivery Note image 3 | Delivery Note / Delivery Note | 4,7,0,2 | stack | no | template |
| `dn_4` | Delivery Note image 4 | Delivery Note / Delivery Note | 4,7,0,3 | stack | no | template |
| `dn_5` | Delivery Note image 5 | Delivery Note / Delivery Note | 4,7,0,4 | stack | no | template |
| `dn_6` | Delivery Note image 6 | Delivery Note / Delivery Note | 4,7,0,5 | stack | no | template |
| `dn_7` | Delivery Note image 7 | Delivery Note / Delivery Note | 4,7,0,6 | stack | no | template |
| `dn_8` | Delivery Note image 8 | Delivery Note / Delivery Note | 4,7,0,7 | stack | no | template |
| `google_earth` | Google Earth screenshot (under Antenna Parameter table) | Site Location (Google Earth) / Google Earth | 4,5,0,0 | stack | no | inferred |
| `site_photo_tower` | Photo Tower | Installation Photo: Site Location / Site Location | 5,7,0,0 | fixed | yes | template |
| `site_view_site` | View Site | Installation Photo: Site Location / Site Location | 5,7,1,0 | fixed | yes | template |
| `bbu_overview` | BBU Installation (photo directly under the section title) | Installation Photo: BBU Installation / BBU Installation | 6,1,0,0 | fixed | yes | inferred |
| `bbu_cabinet` | BBU Cabinet | Installation Photo: BBU Installation / BBU Installation | 6,3,0,0 | fixed | yes | template |
| `mcb_installation` | MCB Installation | Installation Photo: BBU Installation / BBU Installation | 6,3,2,0 | fixed | yes | template |
| `cpri_labelling_1` | CPRI Labelling (photo 1) | Installation Photo: BBU Installation / BBU Installation | 6,5,0,0 | fixed | yes | template |
| `cpri_labelling_2` | CPRI Labelling (photo 2, unlabeled second cell) | Installation Photo: BBU Installation / BBU Installation | 6,5,2,0 | fixed | yes | inferred |
| `apra_overview` | Outdoor APRA power supply (photo directly under the sub-title) | Installation Photo: BBU Installation / BBU Installation | 6,7,0,0 | fixed | yes | inferred |
| `apra_installation` | Outdoor APRA power supply Installation | Installation Photo: BBU Installation / BBU Installation | 6,9,0,0 | fixed | yes | template |
| `equipment_pole_overview` | Overview Equipment & Pole installation | Installation Photo: BBU Installation / BBU Installation | 6,9,2,0 | fixed | yes | template |
| `router_cabinet_closed` | Router Cabinet Installation Closed | Installation Photo: BBU Installation / BBU Installation | 6,11,0,0 | fixed | yes | template |
| `router_cabinet_opened` | Router Cabinet Installation Opened | Installation Photo: BBU Installation / BBU Installation | 6,11,2,0 | fixed | yes | template |
| `antenna_s1_photo` | Antenna photo, Sector 1 | Installation Photo: Antenna Installation / Antenna Installation, Sector 1 | 8,1,0,0 | fixed | yes | template |
| `antenna_s1_sn` | SN New Antenna Equipment Sector 1 | Installation Photo: Antenna Installation / Antenna Installation, Sector 1 | 8,1,1,0 | fixed | yes | template |
| `antenna_s2_photo` | Antenna photo, Sector 2 | Installation Photo: Antenna Installation / Antenna Installation, Sector 2 | 8,4,0,0 | fixed | yes | template |
| `antenna_s2_sn` | SN New Antenna Equipment Sector 2 | Installation Photo: Antenna Installation / Antenna Installation, Sector 2 | 8,4,1,0 | fixed | yes | template |
| `antenna_s3_photo` | Antenna photo, Sector 3 | Installation Photo: Antenna Installation / Antenna Installation, Sector 3 | 8,7,0,0 | fixed | yes | template |
| `antenna_s3_sn` | SN New Antenna Equipment Sector 3 | Installation Photo: Antenna Installation / Antenna Installation, Sector 3 | 8,7,1,0 | fixed | yes | template |
| `antenna_height_s1_1` | Antenna Height Sector 1, photo 1 of 2 | Installation Photo: Antenna Height / Antenna Height, Sector 1 | 10,1,0,0 | fixed | yes | template |
| `antenna_height_s1_2` | Antenna Height Sector 1, photo 2 of 2 | Installation Photo: Antenna Height / Antenna Height, Sector 1 | 10,1,0,1 | fixed | yes | template |
| `antenna_height_s2_1` | Antenna Height Sector 2, photo 1 of 2 | Installation Photo: Antenna Height / Antenna Height, Sector 2 | 10,3,0,0 | fixed | yes | template |
| `antenna_height_s2_2` | Antenna Height Sector 2, photo 2 of 2 | Installation Photo: Antenna Height / Antenna Height, Sector 2 | 10,3,0,1 | fixed | yes | template |
| `antenna_height_s3_1` | Antenna Height Sector 3, photo 1 of 2 | Installation Photo: Antenna Height / Antenna Height, Sector 3 | 10,5,0,0 | fixed | yes | template |
| `antenna_height_s3_2` | Antenna Height Sector 3, photo 2 of 2 | Installation Photo: Antenna Height / Antenna Height, Sector 3 | 10,5,0,1 | fixed | yes | template |
| `rru_s1a_photo` | RRU photo, Sector 1 A | Installation Photo: RRU Installation / RRU Installation, Sector 1 A | 12,1,0,0 | fixed | yes | template |
| `rru_s1a_sn` | SN New Module Equipment Sector 1 A | Installation Photo: RRU Installation / RRU Installation, Sector 1 A | 12,1,1,0 | fixed | yes | template |
| `rru_s1a_bracket` | RRU Bracket Installation Sector 1 A | Installation Photo: RRU Installation / RRU Installation, Sector 1 A | 12,3,0,0 | fixed | yes | template |
| `rru_s1b_photo` | RRU photo, Sector 1 B | Installation Photo: RRU Installation / RRU Installation, Sector 1 B | 13,1,0,0 | fixed | yes | template |
| `rru_s1b_sn` | SN New Module Equipment Sector 1 B | Installation Photo: RRU Installation / RRU Installation, Sector 1 B | 13,1,1,0 | fixed | yes | template |
| `rru_s1b_bracket` | RRU Bracket Installation Sector 1 B | Installation Photo: RRU Installation / RRU Installation, Sector 1 B | 13,3,0,0 | fixed | yes | template |
| `rru_s2a_photo` | RRU photo, Sector 2 A | Installation Photo: RRU Installation / RRU Installation, Sector 2 A | 15,1,0,0 | fixed | yes | template |
| `rru_s2a_sn` | SN New Module Equipment Sector 2 A | Installation Photo: RRU Installation / RRU Installation, Sector 2 A | 15,1,1,0 | fixed | yes | template |
| `rru_s2a_bracket` | RRU Bracket Installation Sector 2 A | Installation Photo: RRU Installation / RRU Installation, Sector 2 A | 15,3,0,0 | fixed | yes | template |
| `rru_s2b_photo` | RRU photo, Sector 2 B | Installation Photo: RRU Installation / RRU Installation, Sector 2 B | 16,1,0,0 | fixed | yes | template |
| `rru_s2b_sn` | SN New Module Equipment Sector 2 B | Installation Photo: RRU Installation / RRU Installation, Sector 2 B | 16,1,1,0 | fixed | yes | template |
| `rru_s2b_bracket` | RRU Bracket Installation Sector 2 B | Installation Photo: RRU Installation / RRU Installation, Sector 2 B | 16,3,0,0 | fixed | yes | template |
| `rru_s3a_photo` | RRU photo, Sector 3 A | Installation Photo: RRU Installation / RRU Installation, Sector 3 A | 18,1,0,0 | fixed | yes | template |
| `rru_s3a_sn` | SN New Module Equipment Sector 3 A | Installation Photo: RRU Installation / RRU Installation, Sector 3 A | 18,1,1,0 | fixed | yes | template |
| `rru_s3a_bracket` | RRU Bracket Installation Sector 3 A | Installation Photo: RRU Installation / RRU Installation, Sector 3 A | 18,3,0,0 | fixed | yes | template |
| `rru_s3b_photo` | RRU photo, Sector 3 B | Installation Photo: RRU Installation / RRU Installation, Sector 3 B | 19,1,0,0 | fixed | yes | template |
| `rru_s3b_sn` | SN New Module Equipment Sector 3 B | Installation Photo: RRU Installation / RRU Installation, Sector 3 B | 19,1,1,0 | fixed | yes | template |
| `rru_s3b_bracket` | RRU Bracket Installation Sector 3 B | Installation Photo: RRU Installation / RRU Installation, Sector 3 B | 19,3,0,0 | fixed | yes | template |
| `azimuth_s1` | Antenna Azimuth Sector 1 | Installation Photo: Antenna Azimuth / Antenna Azimuth | 21,1,0,0 | fixed | yes | template |
| `azimuth_s2` | Antenna Azimuth Sector 2 | Installation Photo: Antenna Azimuth / Antenna Azimuth | 21,1,1,0 | fixed | yes | template |
| `azimuth_s3` | Antenna Azimuth Sector 3 | Installation Photo: Antenna Azimuth / Antenna Azimuth | 21,3,0,0 | fixed | yes | template |
| `mechanical_s1` | Antenna Mechanical Sector 1 | Installation Photo: Antenna Mechanical / Antenna Mechanical | 23,1,0,0 | fixed | yes | template |
| `mechanical_s2` | Antenna Mechanical Sector 2 | Installation Photo: Antenna Mechanical / Antenna Mechanical | 23,1,1,0 | fixed | yes | template |
| `mechanical_s3` | Antenna Mechanical Sector 3 | Installation Photo: Antenna Mechanical / Antenna Mechanical | 23,3,0,0 | fixed | yes | template |
| `grounding_s1_1` | Grounding Installation Sector 1, photo 1 of 3 | Installation Photo: Grounding / Grounding, Sector 1 | 25,0,0,0 | fixed | yes | inferred |
| `grounding_s1_2` | Grounding Installation Sector 1, photo 2 of 3 | Installation Photo: Grounding / Grounding, Sector 1 | 25,0,1,0 | fixed | yes | inferred |
| `grounding_s1_3` | Grounding Installation Sector 1, photo 3 of 3 | Installation Photo: Grounding / Grounding, Sector 1 | 25,1,0,0 | fixed | yes | inferred |
| `grounding_s2_1` | Grounding Installation Sector 2, photo 1 of 3 | Installation Photo: Grounding / Grounding, Sector 2 | 27,0,0,0 | fixed | yes | inferred |
| `grounding_s2_2` | Grounding Installation Sector 2, photo 2 of 3 | Installation Photo: Grounding / Grounding, Sector 2 | 27,0,1,0 | fixed | yes | inferred |
| `grounding_s2_3` | Grounding Installation Sector 2, photo 3 of 3 | Installation Photo: Grounding / Grounding, Sector 2 | 27,1,0,0 | fixed | yes | inferred |
| `grounding_s3_1` | Grounding Installation Sector 3, photo 1 of 3 | Installation Photo: Grounding / Grounding, Sector 3 | 29,0,0,0 | fixed | yes | inferred |
| `grounding_s3_2` | Grounding Installation Sector 3, photo 2 of 3 | Installation Photo: Grounding / Grounding, Sector 3 | 29,0,1,0 | fixed | yes | inferred |
| `grounding_s3_3` | Grounding Installation Sector 3, photo 3 of 3 | Installation Photo: Grounding / Grounding, Sector 3 | 29,1,0,0 | fixed | yes | inferred |
| `grounding_bbu_1` | Grounding Installation at BBU, photo 1 of 4 | Installation Photo: Grounding / Grounding at BBU | 31,0,0,0 | fixed | yes | inferred |
| `grounding_bbu_2` | Grounding Installation at BBU, photo 2 of 4 | Installation Photo: Grounding / Grounding at BBU | 31,0,1,0 | fixed | yes | inferred |
| `grounding_bbu_3` | Grounding Installation at BBU, photo 3 of 4 | Installation Photo: Grounding / Grounding at BBU | 31,1,0,0 | fixed | yes | inferred |
| `grounding_bbu_4` | Grounding Installation at BBU, photo 4 of 4 | Installation Photo: Grounding / Grounding at BBU | 31,1,1,0 | fixed | yes | inferred |
| `gps_1` | GPS Installation, photo 1 of 4 | Installation Photo: GPS / GPS Installation | 33,0,0,0 | fixed | yes | inferred |
| `gps_2` | GPS Installation, photo 2 of 4 | Installation Photo: GPS / GPS Installation | 33,0,1,0 | fixed | yes | inferred |
| `gps_3` | GPS Installation, photo 3 of 4 | Installation Photo: GPS / GPS Installation | 33,1,0,0 | fixed | yes | inferred |
| `gps_4` | GPS Installation, photo 4 of 4 | Installation Photo: GPS / GPS Installation | 33,1,1,0 | fixed | yes | inferred |

"inferred" = the template does not name that cell; the meaning was inferred from layout. Confirm with a supervisor before relying on those.

## Fields (23)

| Field id | Label | Type | Required |
|---|---|---|---|
| `siteId` | Site ID | text | yes |
| `siteName` | Site Name | text | yes |
| `region` | Region | text | yes |
| `siteAddress` | Site Address | multiline | yes |
| `longitude` | Longitude | longitude | yes |
| `latitude` | Latitude | latitude | yes |
| `btsType` | BTS Type | text | yes |
| `sow` | SOW | text | yes |
| `poNumber` | PO Number | multiline | yes |
| `band` | Band | text | yes |
| `detailSow` | Detail SOW | text | yes |
| `height_s1` | Antenna Height Sector 1 (m) | number | yes |
| `height_s2` | Antenna Height Sector 2 (m) | number | yes |
| `height_s3` | Antenna Height Sector 3 (m) | number | yes |
| `azimuth_s1` | Azimuth Antenna Sector 1 (degrees) | number | yes |
| `azimuth_s2` | Azimuth Antenna Sector 2 (degrees) | number | yes |
| `azimuth_s3` | Azimuth Antenna Sector 3 (degrees) | number | yes |
| `mechanical_s1` | Mechanical Antenna Sector 1 (degrees) | number | yes |
| `mechanical_s2` | Mechanical Antenna Sector 2 (degrees) | number | yes |
| `mechanical_s3` | Mechanical Antenna Sector 3 (degrees) | number | yes |
| `obstacle_s1` | Have Obstacle in Front Antenna, Sector 1 | yesno | yes |
| `obstacle_s2` | Have Obstacle in Front Antenna, Sector 2 | yesno | yes |
| `obstacle_s3` | Have Obstacle in Front Antenna, Sector 3 | yesno | yes |

## Text cells written

| Write id | Table,Row,Cell | Value |
|---|---|---|
| `cover_0` | 1,0,2 | {"field":"siteId"} |
| `cover_1` | 1,1,2 | {"field":"siteName"} |
| `cover_2` | 1,2,2 | {"field":"region"} |
| `cover_3` | 1,3,2 | {"field":"siteAddress"} |
| `cover_4` | 1,4,2 | {"join":{"fields":["longitude","latitude"],"sep":" / ","suffix":""}} |
| `cover_5` | 1,5,2 | {"field":"btsType"} |
| `cover_6` | 1,6,2 | {"field":"sow"} |
| `cover_7` | 1,7,2 | {"field":"poNumber"} |
| `install_header_0` | 5,0,2 | {"field":"siteId"} |
| `install_header_1` | 5,1,2 | {"field":"siteName"} |
| `install_header_2` | 5,2,2 | {"field":"band"} |
| `install_header_3` | 5,3,2 | {"field":"detailSow"} |
| `loc_height` | 4,2,1 | {"join":{"fields":["height_s1","height_s2","height_s3"],"sep":" / ","suffix":""}} |
| `loc_azimuth` | 4,3,1 | {"join":{"fields":["azimuth_s1","azimuth_s2","azimuth_s3"],"sep":"/","suffix":""}} |
| `loc_mechanical` | 4,4,1 | {"join":{"fields":["mechanical_s1","mechanical_s2","mechanical_s3"],"sep":" / ","suffix":"°"}} |
| `obstacle_s1` | 8,2,1 | {"field":"obstacle_s1","upper":true} |
| `obstacle_s2` | 8,5,1 | {"field":"obstacle_s2","upper":true} |
| `obstacle_s3` | 8,8,1 | {"field":"obstacle_s3","upper":true} |

## Open questions (not resolvable from the template alone)

1. **Delivery Note**: how many images are required? The example has 5 stacked screenshot slices; we allow 1 to 8.
2. **Google Earth area** (page 3): empty in the template; presumed screenshot placeholder. Slot `google_earth` is optional and marked "inferred".
3. **Unlabeled photo cells** (BBU overview, second CPRI photo, APRA overview, Grounding x3 per sector, Grounding at BBU x4, GPS x4): meaning inferred from position.
4. **Hand-off**: the generated file ends before the checklist. If another team must continue in the SAME file, a "keep untouched" mode would be needed (it would carry example data from another site); not implemented.
