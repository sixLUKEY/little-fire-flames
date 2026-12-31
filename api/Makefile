build-School:
	npm ci --ignore-scripts --no-audit --no-fund
	npm run build
	cp package.json package-lock.json "$(ARTIFACTS_DIR)/"
	cp -R dist "$(ARTIFACTS_DIR)/"
	npm ci --prefix "$(ARTIFACTS_DIR)" --omit=dev --ignore-scripts --no-audit --no-fund
