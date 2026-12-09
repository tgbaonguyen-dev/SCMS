# Stage 1: Build React + Vite frontend with same-origin API base URL
FROM node:22-alpine AS frontend-build
WORKDIR /src/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
ARG VITE_API_BASE_URL=""
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
RUN npx tsc -p tsconfig.app.json --noEmit && npx vite build

# Stage 2: Restore and publish .NET 10 backend
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS backend-build
WORKDIR /src/backend
COPY backend/Directory.Build.props backend/global.json ./
COPY backend/src/SCMS.Domain/SCMS.Domain.csproj src/SCMS.Domain/
COPY backend/src/SCMS.Data/SCMS.Data.csproj src/SCMS.Data/
COPY backend/src/SCMS.Business/SCMS.Business.csproj src/SCMS.Business/
COPY backend/src/SCMS.Api/SCMS.Api.csproj src/SCMS.Api/
RUN dotnet restore src/SCMS.Api/SCMS.Api.csproj
COPY backend/src/ src/
RUN dotnet publish src/SCMS.Api/SCMS.Api.csproj -c Release -o /app/publish --no-restore

# Stage 3: Minimal ASP.NET Core 10 runtime with Vietnamese PDF fonts, GSSAPI runtime lib, tzdata, and bundled SPA.
# Note: Container stays on the default UID so Railway mounted volumes (/data, owned by root) remain writable.
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
RUN apt-get update \
    && apt-get install -y --no-install-recommends fontconfig fonts-dejavu-core libgssapi-krb5-2 tzdata \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=backend-build /app/publish ./
COPY --from=frontend-build /src/frontend/dist ./wwwroot

ENV ASPNETCORE_ENVIRONMENT=Production
ENV TZ=Asia/Ho_Chi_Minh
EXPOSE 8080

ENTRYPOINT ["dotnet", "SCMS.Api.dll"]
