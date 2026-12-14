FROM onlyoffice/documentserver:latest

# Auto-assembly: periodically force-save edited documents (callback status=6) so changes
# are persisted to MinIO while users are still editing, without needing Ctrl+S or closing the editor.
# Uses local-production-linux.json (loaded after local.json by node-config, NODE_ENV=production-linux)
# so the entrypoint's edits to local.json (JWT, etc.) do not overwrite it.
COPY --chown=ds:ds local-production-linux.json /etc/onlyoffice/documentserver/local-production-linux.json

# Custom desktop CSS hiding #header-logo (preserving AGPL v3 LICENSE & About legal notices)
COPY --chown=ds:ds css/documenteditor/app.css css/documenteditor/app.css.gz /var/www/onlyoffice/documentserver/web-apps/apps/documenteditor/main/resources/css/
COPY --chown=ds:ds css/spreadsheeteditor/app.css css/spreadsheeteditor/app.css.gz /var/www/onlyoffice/documentserver/web-apps/apps/spreadsheeteditor/main/resources/css/
COPY --chown=ds:ds css/presentationeditor/app.css css/presentationeditor/app.css.gz /var/www/onlyoffice/documentserver/web-apps/apps/presentationeditor/main/resources/css/
COPY --chown=ds:ds css/pdfeditor/app.css css/pdfeditor/app.css.gz /var/www/onlyoffice/documentserver/web-apps/apps/pdfeditor/main/resources/css/

# Custom mobile CSS: collapse ONLY the 26px/34px logo bar while keeping the 56px subnavbar offset intact
RUN for f in /var/www/onlyoffice/documentserver/web-apps/apps/*/mobile/css/app*.css; do \
      [ -f "$f" ] || continue; \
      chmod u+w "$f" "${f}.gz" 2>/dev/null || true; \
      printf '\n.navbar.main-navbar.navbar-with-logo,.md .navbar.navbar-with-logo,.ios .navbar.navbar-with-logo{height:0!important;min-height:0!important;overflow:hidden!important}.navbar.main-navbar .main-logo{display:none!important}.page.page-with-subnavbar.page-with-logo .page-content{--f7-page-subnavbar-offset:0px!important}.page.page-with-logo .subnavbar{top:0!important}\n' >> "$f"; \
      gzip -k -f "$f"; \
      chown ds:ds "$f" "${f}.gz"; \
    done
