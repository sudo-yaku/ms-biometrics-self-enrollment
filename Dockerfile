ARG NODE_VERSION="20.16.0"

FROM harbor.use.ucdp.net/docker-hub-proxy/library/node:${NODE_VERSION}
ARG ARTIFACT
WORKDIR /usr/app

COPY ./package.json     ./
COPY ./dist/$ARTIFACT   ./dist
COPY ./definitions      ./definitions

CMD ["node", "dist/index.js"]
