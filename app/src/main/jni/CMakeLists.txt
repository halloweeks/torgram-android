cmake_minimum_required(VERSION 3.22.1)

project(torgram)

file(GLOB TORGRAM_SOURCES
    "${CMAKE_CURRENT_SOURCE_DIR}/src/*.cpp"
)

add_library(
    torgram
    SHARED
    ${TORGRAM_SOURCES}
)

target_include_directories(torgram PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/include
)

target_link_directories(torgram PRIVATE
    "$ENV{PREFIX}/lib"
)

target_link_libraries(torgram
    log
    sodium
)

# 16 KB page alignment
target_link_options(torgram PRIVATE
    "-Wl,-z,max-page-size=16384"
)

# Debug symbols
target_compile_options(torgram PRIVATE
    -g
)