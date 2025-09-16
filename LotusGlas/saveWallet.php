<?php
header("Content-Type: application/json");

$file = __DIR__ . "/assets/wallets.json";
$data = json_decode(file_get_contents($file), true);

$input = json_decode(file_get_contents("php://input"), true);

if ($input && isset($input["name"]) && isset($input["address"])) {
    $data[] = [
        "name" => $input["name"],
        "address" => $input["address"]
    ];
    file_put_contents($file, json_encode($data, JSON_PRETTY_PRINT));
    echo json_encode(["status" => "ok"]);
} else {
    echo json_encode(["status" => "error"]);
}
