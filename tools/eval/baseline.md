# Indian plan benchmark v1

100 plans, including 20 phone photos. Local OCR and mock VLM.
Successful parses 97.0%. Failed parses count as misses.

| Detection | Precision | Recall | F1 |
| --- | ---: | ---: | ---: |
| Wall | 71.24% | 54.62% | 61.83% |
| Room | 12.73% | 13.57% | 13.14% |
| Door | 0.37% | 0.29% | 0.32% |
| Window | 13.11% | 7.67% | 9.67% |
| Ventilator | 10.81% | 8.00% | 9.20% |

- Wall position error averages 42.7 mm over 4265.4 of 7809.6 m of centerline.
- Matched 95 of 700 rooms. Mean absolute area error is 31.82% and name accuracy is 87.37% on matches.
- Swing accuracy is N/A across 0 matched hinged doors.
- Mean absolute scale error is 21.23%.
- 0.00% of expected rooms are reachable from the entrance. 0 plans (0.00%) have full connectivity.

## Opening confusion counts

Rows show truth and columns show predictions. None marks misses or extra predictions.

| Truth | door | window | ventilator | opening | none |
| --- | ---: | ---: | ---: | ---: | ---: |
| door | 2 | 0 | 0 | 0 | 698 |
| window | 1 | 46 | 0 | 0 | 553 |
| ventilator | 0 | 2 | 8 | 0 | 90 |
| opening | 0 | 0 | 0 | 0 | 0 |
| none | 532 | 303 | 66 | 0 | 0 |

## Failed seeds

- Seed 50 failed with ZeroDivisionError at pipeline.plan_text:scale_from_room_sizes
- Seed 61 failed with ZeroDivisionError at pipeline.plan_text:scale_from_room_sizes
- Seed 93 failed with ValidationError at pipeline.cv_parser:_estimate_scale
