# PSL datasets and learning-resource review

This is a research note, not a claim that either dataset has been downloaded, independently audited, or integrated into the application. Dataset pages and licenses can change; verify the exact revision and included assets before any use.

## Official PSL learning resources

- [Pakistan Sign Language (PSL.org.pk)](https://psl.org.pk/)
- [Official PSL dictionary](https://psl.org.pk/dictionary)

The application links to the official resource rather than copying its demonstrations. Obtain permission and check applicable terms before embedding, redistributing, or using any content for training.

## Candidate datasets

### Bakhtyar12/Pakistani-Sign-Language (Hugging Face)

The dataset page/README describes a MediaPipe landmark sequence dataset, with 30-frame sequences and hand/upper-body landmark features, intended for a CNN-LSTM-style recognition workflow. The repository description reports an MIT license. The available description does not establish robust signer diversity, regional coverage, label validation, consent for every asset/use, or independent recognition performance. Confirm all of those from the current upstream data and maintain a signer-independent test split before considering integration. A temporal dataset is architecturally more relevant to dynamic gestures than isolated still images, but its existence does not establish production readiness.

- [Dataset page](https://huggingface.co/datasets/Bakhtyar12/Pakistani-Sign-Language)
- [Dataset README](https://huggingface.co/datasets/Bakhtyar12/Pakistani-Sign-Language/blob/main/README.md)

### sultanyousuf/Pakistani-Sign-Language-PSL-Dataset (GitHub)

The repository is presented as a static image gesture dataset. Search-indexed repository information reports CC0-1.0; inspect the current repository license, image provenance, consent, class definitions, signer counts, and regional representation directly before relying on that report. A still-image dataset may be useful for static-pose experiments but does not by itself provide temporal examples for dynamic signs or continuous signing.

- [Dataset repository](https://github.com/sultanyousuf/Pakistani-Sign-Language-PSL-Dataset)

## Integration decision

Neither candidate is currently integrated into this static app, and no new gesture class is claimed on the basis of dictionary words or these dataset listings. Before integrating either source:

1. Verify the license at the exact pinned revision and for all included material; document attribution/notice requirements.
2. Review collection methodology, participant consent, signer identity/count, demographic and regional variation, annotation quality, and train/test leakage.
3. Evaluate on held-out signers and recording conditions, including temporal and two-handed examples where applicable; publish per-class errors and abstention behavior.
4. Obtain review from Deaf PSL users and qualified PSL educators, and clearly label regional variants.
5. Package an appropriately licensed, versioned model for local inference; make model download/size and network behavior explicit, and provide graceful offline/unknown fallbacks.

PSL is its own language. Do not substitute ASL labels or signs, and do not present unreviewed model predictions as translation or interpretation.
