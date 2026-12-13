FROM onlyoffice/documentserver:latest

# Custom desktop CSS hiding #header-logo (preserving AGPL v3 LICENSE & About legal notices)
COPY --chown=ds:ds css/documenteditor/app.css css/documenteditor/app.css.gz /var/www/onlyoffice/documentserver/web-apps/apps/documenteditor/main/resources/css/
COPY --chown=ds:ds css/spreadsheeteditor/app.css css/spreadsheeteditor/app.css.gz /var/www/onlyoffice/documentserver/web-apps/apps/spreadsheeteditor/main/resources/css/
COPY --chown=ds:ds css/presentationeditor/app.css css/presentationeditor/app.css.gz /var/www/onlyoffice/documentserver/web-apps/apps/presentationeditor/main/resources/css/
COPY --chown=ds:ds css/pdfeditor/app.css css/pdfeditor/app.css.gz /var/www/onlyoffice/documentserver/web-apps/apps/pdfeditor/main/resources/css/

# Custom mobile CSS: safely hide only .main-logo without breaking Framework7 navbar/page offsets
RUN for f in /var/www/onlyoffice/documentserver/web-apps/apps/*/mobile/css/app*.css; do \
      [ -f "$f" ] || continue; \
      chmod u+w "$f" "${f}.gz" 2>/dev/null || true; \
      printf '\n.navbar.main-navbar .main-logo{display:none!important}\n' >> "$f"; \
      gzip -k -f "$f"; \
      chown ds:ds "$f" "${f}.gz"; \
    done
