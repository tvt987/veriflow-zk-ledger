FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY ZkLedger.sln ./
COPY src/ZkLedger.Core/ZkLedger.Core.csproj src/ZkLedger.Core/
COPY src/ZkLedger.Api/ZkLedger.Api.csproj src/ZkLedger.Api/
COPY tests/ZkLedger.Tests/ZkLedger.Tests.csproj tests/ZkLedger.Tests/
RUN dotnet restore ZkLedger.sln

COPY . .
RUN dotnet publish src/ZkLedger.Api/ZkLedger.Api.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app

ENV ASPNETCORE_URLS=http://+:8080
ENV DOTNET_EnableDiagnostics=0

COPY --from=build /app/publish ./
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD curl -fsS http://localhost:8080/health || exit 1

ENTRYPOINT ["dotnet", "ZkLedger.Api.dll"]
