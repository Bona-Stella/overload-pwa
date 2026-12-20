FROM docker.io/library/alpine:3.24.4@sha256:0f49f331d9212aff11b932863be4eb01cdf962969aa86dab7d1ee21ac6f5f52b AS build
ENV GOOS=linux GOARCH=amd64 CGO_ENABLED=0 GOTOOLCHAIN=local \
    GOPROXY=https://proxy.golang.org GOSUMDB=sum.golang.org
WORKDIR /build
RUN set -eu; \
    test "$(uname -m)" = x86_64; \
    wget -O go.tar.gz https://go.dev/dl/go1.27.5.linux-amd64.tar.gz; \
    echo '174b28eaedab04ef98bf14ee72d24122d14f66fcde618c76028b61d9f88fff91  go.tar.gz' | sha256sum -c -; \
    mkdir toolchain source; \
    tar -xf go.tar.gz --strip-components=1 -C toolchain; \
    wget -O caddy.tar.gz https://codeload.github.com/caddyserver/caddy/tar.gz/5e8b49ad6fd12e6509f48b92b66b8c1416917f09; \
    echo 'e07e3d4de7ea9b3c511613b6f283469ab86c725d314145af49a176fcc0a6ed30  caddy.tar.gz' | sha256sum -c -; \
    tar -xf caddy.tar.gz --strip-components=1 -C source; \
    cd source; \
    ../toolchain/bin/go build -mod=readonly -trimpath -buildvcs=false -ldflags='-s -w' -o /build/caddy ./cmd/caddy; \
    echo '3a86097a8d890e71f284a34446633664f899c5e17c7e1050aacf95b0e6417914  /build/caddy' | sha256sum -c -; \
    echo '5961c0a3c65459931c023e0075c09733f09aea4ca439cb85bc4a08bb4f3f568b  /etc/ssl/certs/ca-certificates.crt' | sha256sum -c -

FROM scratch
COPY --from=build --chmod=0555 /build/caddy /usr/bin/caddy
COPY --from=build /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY dist/ /srv/pwa/
ENV XDG_CONFIG_HOME=/config XDG_DATA_HOME=/data
USER 10891:10891
EXPOSE 8081
ENTRYPOINT ["/usr/bin/caddy"]
CMD ["run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
