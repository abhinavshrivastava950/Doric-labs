# Indian plan benchmark v1

100 plans, including 20 phone photos. Local OCR and mock VLM.
Successful parses 99.0%. Failed parses count as misses.

| Detection | Precision | Recall | F1 |
| --- | ---: | ---: | ---: |
| Wall | 70.95% | 55.68% | 62.39% |
| Room | 12.90% | 13.86% | 13.36% |
| Door | 0.37% | 0.29% | 0.32% |
| Window | 13.02% | 7.83% | 9.78% |
| Ventilator | 10.67% | 8.00% | 9.14% |

- Wall position error averages 42.8 mm over 4348.2 of 7809.6 m of centerline.
- Matched 97 of 700 rooms. Mean absolute area error is 32.54% and name accuracy is 87.63% on matches.
- Swing accuracy is N/A across 0 matched hinged doors.
- Mean absolute scale error is 19.69%.
- 0.00% of expected rooms are reachable from the entrance. 0 plans (0.00%) have full connectivity.

## Opening confusion counts

Rows show truth and columns show predictions. None marks misses or extra predictions.

| Truth | door | window | ventilator | opening | none |
| --- | ---: | ---: | ---: | ---: | ---: |
| door | 2 | 0 | 0 | 0 | 698 |
| window | 1 | 47 | 0 | 0 | 552 |
| ventilator | 1 | 2 | 8 | 0 | 89 |
| opening | 0 | 0 | 0 | 0 | 0 |
| none | 539 | 312 | 67 | 0 | 0 |

## Failed seeds

- Seed 93 failed with ValidationError at pipeline.cv_parser:_estimate_scale
