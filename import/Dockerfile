FROM node:24-slim AS builder
WORKDIR /srv/knot-dots
COPY package*.json ./
COPY app/package.json ./app/
COPY import/package.json ./import/
COPY shared/package.json ./shared/
RUN npm clean-install --silent --workspace app --workspace import --workspace shared
COPY app/src/lib/imageLibrary.ts ./app/src/lib/imageLibrary.ts
COPY app/src/lib/models.ts ./app/src/lib/models.ts
COPY app/src/lib/relations.ts ./app/src/lib/relations.ts
COPY import/src ./import/src
COPY shared/src ./shared/src
COPY app/src/lib/locales/de.json /opt/labels/de.json
COPY import/bbsr.csv ./
COPY import/difu.xlsx ./
ENV BBSR_FILE=/srv/knot-dots/bbsr.csv
ENV DIFU_FILE=/srv/knot-dots/difu.xlsx
ENTRYPOINT ["npm", "run", "--workspace", "import"]
