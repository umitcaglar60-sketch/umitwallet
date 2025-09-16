<?php
$address = isset($_GET['address']) ? $_GET['address'] : '';
$contract = isset($_GET['contract']) ? $_GET['contract'] : '';
if(!$address){ echo json_encode(array("error"=>"no address")); exit; }

// TRX
$apiNode = "https://api.trongrid.io";
$ch = curl_init();
curl_setopt($ch, CURLOPT_URL, $apiNode."/v1/accounts/".$address);
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
$res = curl_exec($ch);
curl_close($ch);
$trx = 0;
$j = json_decode($res, true);
if(isset($j['data'][0]['balance'])) $trx = $j['data'][0]['balance']/1e6;

// Tokens (TRC20)
$ch = curl_init();
curl_setopt($ch, CURLOPT_URL, $apiNode."/v1/accounts/".$address."/tokens");
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
$res2 = curl_exec($ch);
curl_close($ch);
$tokens = array();
$j2 = json_decode($res2, true);
if(is_array($j2)){
  foreach($j2 as $t){
    if(isset($t['tokenId']) && isset($t['balance'])){
      $dec = isset($t['decimals']) ? (int)$t['decimals'] : 6;
      $tokens[$t['tokenSymbol'] ?? $t['tokenName'] ?? $t['tokenId']] = $t['balance'] / pow(10,$dec);
    }
  }
}

// Eğer contract paramı varsa yalnızca onu döndür
if($contract){
  $out = array("trx"=>$trx, "tokens"=>$tokens);
  echo json_encode($out);
  exit;
}

// Tam çıktı
$out = array("trx"=>$trx, "tokens"=>$tokens);
echo json_encode($out);
?>