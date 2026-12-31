# Runs Horizon, a Minecraft server written in Rust (https://github.com/horizon-rust/horizon).
# Its installer only accepts releases signed by the Horizon project. No Minecraft files are included.
FROM debian:trixie-slim AS server
RUN apt-get update -qq \
    && apt-get install -y -qq --no-install-recommends ca-certificates curl openssl \
    && rm -rf /var/lib/apt/lists/*
RUN curl -fsSL --proto =https -o /tmp/install.sh https://dl.playhorizon.dev/install/install.sh \
    && sh /tmp/install.sh --dir /opt/horizon --bin /usr/local/bin \
    && rm /tmp/install.sh
COPY start.sh /usr/local/bin/start-horizon
WORKDIR /data
USER 1000:1000
CMD ["sh", "/usr/local/bin/start-horizon"]

# Used once by scripts/horizon-prepare.mjs, which needs Java.
FROM eclipse-temurin:25-jre AS prepare
COPY --from=server /opt/horizon /opt/horizon
ENTRYPOINT ["/opt/horizon/current/horizon-prepare"]
