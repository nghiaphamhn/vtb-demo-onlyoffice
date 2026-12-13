FROM onlyoffice/documentserver:latest

# Custom CSS hiding #header-logo (preserving AGPL v3 LICENSE & About legal notices)
COPY --chown=ds:ds css/documenteditor/app.css css/documenteditor/app.css.gz /var/www/onlyoffice/documentserver/web-apps/apps/documenteditor/main/resources/css/
COPY --chown=ds:ds css/spreadsheeteditor/app.css css/spreadsheeteditor/app.css.gz /var/www/onlyoffice/documentserver/web-apps/apps/spreadsheeteditor/main/resources/css/
COPY --chown=ds:ds css/presentationeditor/app.css css/presentationeditor/app.css.gz /var/www/onlyoffice/documentserver/web-apps/apps/presentationeditor/main/resources/css/
COPY --chown=ds:ds css/pdfeditor/app.css css/pdfeditor/app.css.gz /var/www/onlyoffice/documentserver/web-apps/apps/pdfeditor/main/resources/css/
